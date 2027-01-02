-- Restore rows from a Pulsera data export (Settings → Data & privacy).
--
-- Runs with the caller's own rights (security invoker), so row-level security
-- applies to every insert, and user_id is always set to the signed-in user.
-- Every foreign key includes user_id, so a restored row can only point at the
-- caller's own rows.
--
-- * Restoring a backup of the same account keeps the original ids and adds back
--   only what is missing; nothing that exists is changed or deleted.
-- * Restoring another account's backup gives every row a new id derived from the
--   old id and the caller's id, so references stay consistent across calls and
--   restoring the same file twice adds nothing the second time.
-- * Rows that can't be restored (a missing parent, a broken value) are skipped and
--   counted; they never stop the rest of the restore.
create or replace function public.restore_backup_rows(p_table text, p_rows jsonb, p_source_user uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_keep boolean;
  v_allowed text[];
  v_uuid_cols text[];
  v_row jsonb;
  v_col text;
  v_hex text;
  v_cols text;
  v_sql text;
  v_n integer;
  v_exists boolean;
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

  v_keep := p_source_user is not distinct from v_uid;

  select array_agg(a.attname::text order by a.attnum),
         coalesce(array_agg(a.attname::text order by a.attnum) filter (where a.atttypid = 'uuid'::regtype and a.attname <> 'user_id'), '{}')
    into v_allowed, v_uuid_cols
    from pg_catalog.pg_attribute a
   where a.attrelid = ('public.' || quote_ident(p_table))::regclass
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

      -- Card pictures come back only if the file is still in this account's storage.
      if p_table = 'flashcards' then
        foreach v_col in array array['front_image_path', 'back_image_path'] loop
          if jsonb_typeof(v_row -> v_col) = 'string' and not exists (
            select 1 from storage.objects o
             where o.bucket_id = 'note-assets'
               and o.name = v_row ->> v_col
               and (storage.foldername(o.name))[1] = v_uid::text
          ) then
            v_row := jsonb_set(v_row, array[v_col], 'null'::jsonb);
          end if;
        end loop;
      end if;

      -- Only columns present in the backup are written, so older backups get today's defaults.
      select string_agg(quote_ident(k), ', ') into v_cols
        from jsonb_object_keys(v_row) k
       where k = any (v_allowed);
      v_sql := format(
        'insert into public.%I (%s) select %s from pg_catalog.jsonb_populate_record(null::public.%I, $1) on conflict do nothing',
        p_table, v_cols, v_cols, p_table
      );

      execute v_sql using v_row;
      get diagnostics v_n = row_count;

      if v_n > 0 then
        v_restored := v_restored + 1;
      else
        execute format('select exists (select 1 from public.%I where id = $1)', p_table)
          into v_exists using (v_row ->> 'id')::uuid;
        if v_exists then
          v_present := v_present + 1;
        elsif p_table in ('subject_groups', 'subjects', 'folders') and (v_row ->> 'name') is not null then
          -- The name is taken by something created since; keep both.
          v_row := jsonb_set(v_row, '{name}', to_jsonb(left(btrim(v_row ->> 'name'), 108) || ' (restored)'));
          execute v_sql using v_row;
          get diagnostics v_n = row_count;
          if v_n > 0 then
            v_restored := v_restored + 1;
          else
            v_skipped := v_skipped + 1;
          end if;
        else
          v_skipped := v_skipped + 1;
        end if;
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
