-- Restore: pictures on handwritten notebook pages come back only if their file is
-- still in this account's storage and isn't queued for deletion (as for flashcard
-- pictures). Otherwise the page is restored without that picture, rather than with
-- an entry that can never load. Everything else is unchanged from
-- 20261231180204_restore_backup_rows_retry.
create or replace function public.restore_backup_rows(p_table text, p_rows jsonb, p_source_user uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rel regclass;
  v_keep boolean;
  v_allowed text[];
  v_uuid_cols text[];
  v_null_cols text[];
  v_row jsonb;
  v_col text;
  v_con text;
  v_hex text;
  v_cols text;
  v_sql text;
  v_n integer;
  v_try integer;
  v_renamed boolean;
  v_restored integer := 0;
  v_present integer := 0;
  v_skipped integer := 0;
  v_error text;
begin
  if v_uid is null then
    raise exception 'Sign in to restore a backup' using errcode = '42501';
  end if;
  if p_table is null or p_table not in (
    'trash_batches', 'subject_groups', 'subjects', 'folders', 'notes', 'note_pages', 'note_versions',
    'tasks', 'task_completions', 'study_sessions', 'study_goals', 'study_journal', 'exams',
    'flashcard_decks', 'flashcards', 'flashcard_reviews', 'practice_tests', 'practice_attempts',
    'ai_conversations', 'ai_messages', 'bookmarks'
  ) then
    raise exception 'This kind of data can''t be restored' using errcode = '22023';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'Send between 0 and 500 rows at a time' using errcode = '22023';
  end if;

  v_rel := ('public.' || quote_ident(p_table))::regclass;
  v_keep := p_source_user is not distinct from v_uid;

  select array_agg(a.attname::text order by a.attnum),
         coalesce(array_agg(a.attname::text order by a.attnum) filter (where a.atttypid = 'uuid'::regtype and a.attname <> 'user_id'), '{}')
    into v_allowed, v_uuid_cols
    from pg_catalog.pg_attribute a
   where a.attrelid = v_rel
     and a.attnum > 0
     and not a.attisdropped
     and a.attgenerated = '';

  for v_row in select value from jsonb_array_elements(p_rows) loop
    begin
      if jsonb_typeof(v_row) <> 'object' or (v_row ->> 'id') is null then
        raise exception 'Row without an id' using errcode = '22023';
      end if;
      -- A timer that was running when the backup was made is not brought back as running.
      if p_table = 'study_sessions' and (v_row ->> 'status') in ('running', 'paused') then
        raise exception 'Session still in progress in the backup' using errcode = '22023';
      end if;

      v_row := v_row || jsonb_build_object('user_id', v_uid);

      if not v_keep then
        foreach v_col in array v_uuid_cols loop
          if jsonb_typeof(v_row -> v_col) = 'string' then
            v_hex := md5(v_uid::text || ':' || ((v_row ->> v_col)::uuid)::text);
            v_row := jsonb_set(v_row, array[v_col], to_jsonb(
              substr(v_hex, 1, 8) || '-' || substr(v_hex, 9, 4) || '-8' || substr(v_hex, 14, 3) || '-'
              || substr('89ab', (('x' || substr(v_hex, 17, 1))::bit(4)::integer % 4) + 1, 1)
              || substr(v_hex, 18, 3) || '-' || substr(v_hex, 21, 12)
            ));
          end if;
        end loop;
      end if;

      -- Card pictures come back only if the file is still in this account's storage
      -- and isn't waiting to be deleted.
      if p_table = 'flashcards' then
        foreach v_col in array array['front_image_path', 'back_image_path'] loop
          if jsonb_typeof(v_row -> v_col) = 'string' and (
            not exists (
              select 1 from storage.objects o
               where o.bucket_id = 'note-assets'
                 and o.name = v_row ->> v_col
                 and (storage.foldername(o.name))[1] = v_uid::text
            )
            or exists (
              select 1 from public.storage_deletion_queue q
               where q.bucket_id = 'note-assets'
                 and (q.path = v_row ->> v_col or (q.is_prefix and starts_with(v_row ->> v_col, q.path)))
            )
          ) then
            v_row := jsonb_set(v_row, array[v_col], 'null'::jsonb);
          end if;
        end loop;
      end if;

      -- Pictures on handwritten pages follow the same rule: an entry is kept only if
      -- its file is still in this account's storage and isn't waiting to be deleted.
      if p_table = 'note_pages' and jsonb_typeof(v_row -> 'images') = 'array' then
        v_row := jsonb_set(v_row, '{images}', coalesce((
          select jsonb_agg(t.e order by t.n)
            from jsonb_array_elements(v_row -> 'images') with ordinality as t(e, n)
           where jsonb_typeof(t.e -> 'path') = 'string'
             and exists (
               select 1 from storage.objects o
                where o.bucket_id = 'note-assets'
                  and o.name = t.e ->> 'path'
                  and (storage.foldername(o.name))[1] = v_uid::text
             )
             and not exists (
               select 1 from public.storage_deletion_queue q
                where q.bucket_id = 'note-assets'
                  and (q.path = t.e ->> 'path' or (q.is_prefix and starts_with(t.e ->> 'path', q.path)))
             )
        ), '[]'::jsonb));
      end if;

      -- Only columns present in the backup are written, so older backups get today's defaults.
      select string_agg(quote_ident(k), ', ') into v_cols
        from jsonb_object_keys(v_row) k
       where k = any (v_allowed);
      v_sql := format(
        'insert into public.%I (%s) select %s from pg_catalog.jsonb_populate_record(null::public.%I, $1) on conflict (id) do nothing',
        p_table, v_cols, v_cols, p_table
      );

      v_n := null;
      v_renamed := false;
      for v_try in 1..6 loop
        begin
          execute v_sql using v_row;
          get diagnostics v_n = row_count;
          exit;
        exception
          when unique_violation then
            if v_renamed or p_table not in ('subject_groups', 'subjects', 'folders') or (v_row ->> 'name') is null then
              raise;
            end if;
            -- The name is taken by something created since; keep both.
            v_row := jsonb_set(v_row, '{name}', to_jsonb(left(btrim(v_row ->> 'name'), 108) || ' (restored)'));
            v_renamed := true;
          when foreign_key_violation then
            get stacked diagnostics v_con = constraint_name;
            select array_agg(a.attname::text) into v_null_cols
              from pg_catalog.pg_constraint c
              join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
             where c.conrelid = v_rel
               and c.conname = v_con
               and c.confdeltype = 'n'
               and a.attname <> 'user_id';
            if v_null_cols is null or v_try = 6 then
              raise;
            end if;
            foreach v_col in array v_null_cols loop
              v_row := jsonb_set(v_row, array[v_col], 'null'::jsonb);
            end loop;
        end;
      end loop;

      if v_n is null then
        raise exception 'Could not restore this row' using errcode = '22023';
      elsif v_n > 0 then
        v_restored := v_restored + 1;
      else
        v_present := v_present + 1;
      end if;
    exception when others then
      v_skipped := v_skipped + 1;
      v_error := coalesce(v_error, sqlerrm);
    end;
  end loop;

  return jsonb_build_object('restored', v_restored, 'present', v_present, 'skipped', v_skipped, 'error', v_error);
end;
$$;

revoke all on function public.restore_backup_rows(text, jsonb, uuid) from public, anon;
grant execute on function public.restore_backup_rows(text, jsonb, uuid) to authenticated;
