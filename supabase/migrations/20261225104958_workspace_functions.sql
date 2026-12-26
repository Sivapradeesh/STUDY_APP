-- =============================================================================
-- Pulsera · 0003 · Workspace functions
-- Move to recycle bin, storage usage and upload checks, handwritten page order.
-- Restore / purge / account deletion live in 0004 (they contain DELETE
-- statements, which the Supabase MCP asks the project owner to confirm).
-- All functions act only on the caller's rows (auth.uid()).
-- =============================================================================

-- ── Recycle bin: move to trash ───────────────────────────────────────────────
create or replace function public.trash_item(p_type text, p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_batch uuid := gen_random_uuid();
  v_now timestamptz := now();
  v_name text;
  v_subject uuid;
  v_folder uuid;
  v_count integer := 0;
  v_n integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_type = 'document' then
    update public.documents set deleted_at = v_now, trash_batch_id = v_batch
     where id = p_id and user_id = v_uid and deleted_at is null
     returning name, subject_id, folder_id into v_name, v_subject, v_folder;
    get diagnostics v_count = row_count;

  elsif p_type = 'note' then
    update public.notes set deleted_at = v_now, trash_batch_id = v_batch
     where id = p_id and user_id = v_uid and deleted_at is null
     returning title, subject_id, folder_id into v_name, v_subject, v_folder;
    get diagnostics v_count = row_count;

  elsif p_type = 'flashcard_deck' then
    update public.flashcard_decks set deleted_at = v_now, trash_batch_id = v_batch
     where id = p_id and user_id = v_uid and deleted_at is null
     returning name, subject_id into v_name, v_subject;
    get diagnostics v_count = row_count;

  elsif p_type = 'folder' then
    select f.name, f.subject_id, f.parent_id into v_name, v_subject, v_folder
      from public.folders f
     where f.id = p_id and f.user_id = v_uid and f.deleted_at is null;
    if not found then
      raise exception 'Folder not found' using errcode = 'P0002';
    end if;

    with recursive tree as (
      select f.id from public.folders f where f.id = p_id
      union all
      select c.id from public.folders c join tree t on c.parent_id = t.id
       where c.user_id = v_uid and c.deleted_at is null
    )
    update public.folders f set deleted_at = v_now, trash_batch_id = v_batch
      from tree where f.id = tree.id;
    get diagnostics v_count = row_count;

    update public.documents d set deleted_at = v_now, trash_batch_id = v_batch
     where d.user_id = v_uid and d.deleted_at is null
       and d.folder_id in (select f.id from public.folders f where f.trash_batch_id = v_batch);
    get diagnostics v_n = row_count;
    v_count := v_count + v_n;

    update public.notes n set deleted_at = v_now, trash_batch_id = v_batch
     where n.user_id = v_uid and n.deleted_at is null
       and n.folder_id in (select f.id from public.folders f where f.trash_batch_id = v_batch);
    get diagnostics v_n = row_count;
    v_count := v_count + v_n;

  elsif p_type = 'subject' then
    update public.subjects set deleted_at = v_now, trash_batch_id = v_batch
     where id = p_id and user_id = v_uid and deleted_at is null
     returning name into v_name;
    get diagnostics v_count = row_count;
    if v_count = 0 then
      raise exception 'Subject not found' using errcode = 'P0002';
    end if;

    update public.folders set deleted_at = v_now, trash_batch_id = v_batch
     where subject_id = p_id and user_id = v_uid and deleted_at is null;
    get diagnostics v_n = row_count;
    v_count := v_count + v_n;

    update public.documents set deleted_at = v_now, trash_batch_id = v_batch
     where subject_id = p_id and user_id = v_uid and deleted_at is null;
    get diagnostics v_n = row_count;
    v_count := v_count + v_n;

    update public.notes set deleted_at = v_now, trash_batch_id = v_batch
     where subject_id = p_id and user_id = v_uid and deleted_at is null;
    get diagnostics v_n = row_count;
    v_count := v_count + v_n;
  else
    raise exception 'Unknown item type: %', p_type using errcode = '22023';
  end if;

  if v_count = 0 then
    raise exception 'Item not found' using errcode = 'P0002';
  end if;

  insert into public.trash_batches (id, user_id, item_type, item_id, item_name, subject_id, folder_id, item_count)
  values (
    v_batch, v_uid, p_type, p_id, coalesce(v_name, 'Untitled'),
    case when p_type = 'subject' then null else v_subject end,
    v_folder, v_count
  );
  return v_batch;
end;
$$;

-- ── Storage usage & upload checks ────────────────────────────────────────────
create or replace function public.get_storage_usage()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with mine as (
    select d.kind, d.size_bytes, d.deleted_at from public.documents d where d.user_id = (select auth.uid())
  )
  select jsonb_build_object(
    'used_bytes', coalesce((select sum(size_bytes) from mine), 0),
    'trashed_bytes', coalesce((select sum(size_bytes) from mine where deleted_at is not null), 0),
    'file_count', (select count(*) from mine where deleted_at is null),
    'quota_bytes', public.app_setting_bigint('storage_quota_bytes'),
    'max_upload_bytes', public.app_setting_bigint('max_upload_bytes'),
    'by_kind', coalesce(
      (select jsonb_object_agg(k.kind, k.bytes)
         from (select kind, sum(size_bytes) as bytes from mine where deleted_at is null group by kind) k),
      '{}'::jsonb)
  );
$$;

create or replace function public.check_upload(p_size bigint, p_hash text default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_used bigint;
  v_quota bigint := coalesce(public.app_setting_bigint('storage_quota_bytes'), 524288000);
  v_max bigint := coalesce(public.app_setting_bigint('max_upload_bytes'), 52428800);
  v_reason text := 'ok';
  v_duplicates jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select coalesce(sum(size_bytes), 0) into v_used from public.documents where user_id = v_uid;
  if p_size > v_max then
    v_reason := 'file_too_large';
  elsif v_used + p_size > v_quota then
    v_reason := 'quota_exceeded';
  end if;
  if p_hash is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', d.id, 'name', d.name, 'subject_id', d.subject_id,
             'folder_id', d.folder_id, 'in_trash', d.deleted_at is not null)), '[]'::jsonb)
      into v_duplicates
      from (select * from public.documents
             where user_id = v_uid and content_hash = lower(p_hash)
             order by created_at desc limit 5) d;
  end if;
  return jsonb_build_object(
    'allowed', v_reason = 'ok', 'reason', v_reason, 'used_bytes', v_used,
    'quota_bytes', v_quota, 'max_upload_bytes', v_max, 'duplicates', v_duplicates
  );
end;
$$;

-- ── Handwritten pages ────────────────────────────────────────────────────────
create or replace function public.reorder_note_pages(p_note_id uuid, p_page_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  set constraints public.note_pages_unique_number deferred;
  update public.note_pages p
     set page_number = o.ord
    from unnest(p_page_ids) with ordinality as o(id, ord)
   where p.id = o.id and p.note_id = p_note_id and p.user_id = (select auth.uid());
  update public.notes set page_count = cardinality(p_page_ids) where id = p_note_id and user_id = (select auth.uid());
end;
$$;

create or replace function public.renumber_note_pages(p_note_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  set constraints public.note_pages_unique_number deferred;
  with ordered as (
    select id, row_number() over (order by page_number, created_at) as rn
      from public.note_pages where note_id = p_note_id and user_id = (select auth.uid())
  )
  update public.note_pages p set page_number = o.rn from ordered o where p.id = o.id;
  select count(*) into v_count from public.note_pages where note_id = p_note_id and user_id = (select auth.uid());
  update public.notes set page_count = v_count where id = p_note_id and user_id = (select auth.uid());
  return v_count;
end;
$$;

-- ── Execute grants ───────────────────────────────────────────────────────────
revoke execute on function public.trash_item(text, uuid) from public, anon;
revoke execute on function public.get_storage_usage() from public, anon;
revoke execute on function public.check_upload(bigint, text) from public, anon;
revoke execute on function public.reorder_note_pages(uuid, uuid[]) from public, anon;
revoke execute on function public.renumber_note_pages(uuid) from public, anon;
revoke execute on function public.app_setting_bigint(text) from public, anon;

grant execute on function public.trash_item(text, uuid) to authenticated;
grant execute on function public.get_storage_usage() to authenticated;
grant execute on function public.check_upload(bigint, text) to authenticated;
grant execute on function public.reorder_note_pages(uuid, uuid[]) to authenticated;
grant execute on function public.renumber_note_pages(uuid) to authenticated;
grant execute on function public.app_setting_bigint(text) to authenticated;
