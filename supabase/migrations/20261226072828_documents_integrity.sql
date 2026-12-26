-- Documents: trust the stored file, not the browser.
--
-- 1. When a document row is created, its size and type are taken from the
--    uploaded object in Storage (the browser can't under-report the size to get
--    past the storage quota), and a row can't point at a file that isn't there.
--    Named so it runs before documents_enforce_quota (triggers fire by name).
-- 2. After creation the file fields are fixed: a row can be renamed, moved,
--    favourited or trashed, but it can't be pointed at another file.
-- 3. Files uploaded to the documents bucket that never got a row (a closed tab
--    mid-upload, an interrupted conversion) are queued for removal after a day.

create or replace function public.documents_check_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_size bigint;
  v_mime text;
begin
  select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype'
    into v_size, v_mime
    from storage.objects o
   where o.bucket_id = 'documents' and o.name = new.storage_path;
  if not found then
    raise exception 'upload_missing' using errcode = 'P0001';
  end if;
  if v_size is not null then
    new.size_bytes := v_size;
  end if;
  if v_mime is not null and char_length(v_mime) between 1 and 255 then
    new.mime_type := v_mime;
  end if;
  return new;
end;
$$;

create trigger documents_check_upload
  before insert on public.documents
  for each row execute function public.documents_check_upload();

create or replace function public.documents_lock_file_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id
     or new.storage_path <> old.storage_path
     or new.size_bytes <> old.size_bytes
     or new.mime_type <> old.mime_type
     or new.file_extension <> old.file_extension
     or new.kind <> old.kind
     or new.content_hash is distinct from old.content_hash
     or new.source <> old.source then
    raise exception 'document_file_locked' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger documents_lock_file_fields
  before update on public.documents
  for each row execute function public.documents_lock_file_fields();

-- Scheduled job (runs as the database owner, never through the API).
create or replace function public.queue_orphan_document_files()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.storage_deletion_queue (user_id, bucket_id, path)
  select (storage.foldername(o.name))[1]::uuid, 'documents', o.name
    from storage.objects o
   where o.bucket_id = 'documents'
     and o.created_at < now() - interval '1 day'
     and (storage.foldername(o.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and exists (select 1 from auth.users u where u.id = (storage.foldername(o.name))[1]::uuid)
     and not exists (select 1 from public.documents d where d.storage_path = o.name)
     and not exists (select 1 from public.storage_deletion_queue q where q.bucket_id = 'documents' and q.path = o.name);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.documents_check_upload() from public, anon, authenticated;
revoke execute on function public.documents_lock_file_fields() from public, anon, authenticated;
revoke execute on function public.queue_orphan_document_files() from public, anon, authenticated;

select cron.schedule('pulsera-orphan-document-files', '41 3 * * *', $job$select public.queue_orphan_document_files()$job$);
