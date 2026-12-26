-- =============================================================================
-- Pulsera · 0001 · Core schema
-- Accounts, academic workspace (groups → subjects → folders), documents,
-- notes (text + handwritten pages + versions), recycle bin and storage.
--
-- Security model
--   * Every user-owned row carries user_id (defaults to auth.uid()).
--   * RLS on every table: a user can only see and change their own rows.
--   * Composite foreign keys (child.parent_id, child.user_id) → parent(id, user_id)
--     make it impossible to attach a row to another user's subject/folder,
--     even when the attacker knows the other row's UUID.
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- ── Helpers ──────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Application-wide settings: readable by everyone, writable only by the service role.
create table public.app_settings (
  key text primary key check (key ~ '^[a-z0-9_]{1,64}$'),
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);

insert into public.app_settings (key, value, description) values
  ('storage_quota_bytes', '524288000', 'Per-user document storage quota (500 MB).'),
  ('max_upload_bytes', '52428800', 'Largest single upload (50 MB, the Supabase free-plan file limit).'),
  ('trash_retention_days', '30', 'Days an item stays in the recycle bin before permanent deletion.');

create or replace function public.app_setting_bigint(p_key text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select (s.value #>> '{}')::bigint from public.app_settings s where s.key = p_key;
$$;

-- ── Profiles & preferences ───────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_path text check (char_length(avatar_path) <= 512),
  avatar_url text check (char_length(avatar_url) <= 2048),
  college text check (char_length(college) <= 160),
  course text check (char_length(course) <= 120),
  department text check (char_length(department) <= 120),
  semester text check (char_length(semester) <= 40),
  study_goal text check (char_length(study_goal) <= 500),
  preferred_study_hours jsonb not null default '[]'::jsonb
    check (jsonb_typeof(preferred_study_hours) = 'array' and jsonb_array_length(preferred_study_hours) <= 6),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.validate_time_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Unknown time zone: %', new.time_zone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_time_zone
  before insert or update of time_zone on public.profiles
  for each row execute function public.validate_time_zone();

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  accent text not null default 'teal'
    check (accent in ('teal', 'indigo', 'violet', 'rose', 'amber', 'emerald', 'sky', 'slate')),
  focus_minutes smallint not null default 25 check (focus_minutes between 1 and 240),
  short_break_minutes smallint not null default 5 check (short_break_minutes between 1 and 60),
  long_break_minutes smallint not null default 15 check (long_break_minutes between 1 and 120),
  long_break_interval smallint not null default 4 check (long_break_interval between 1 and 12),
  auto_start_breaks boolean not null default false,
  auto_start_focus boolean not null default false,
  sound_enabled boolean not null default true,
  sound_volume real not null default 0.6 check (sound_volume between 0 and 1),
  completion_sound text not null default 'chime' check (completion_sound in ('chime', 'bell', 'soft', 'none')),
  ambient_sound text not null default 'none' check (ambient_sound in ('none', 'rain', 'white', 'brown', 'pink')),
  haptics_enabled boolean not null default true,
  notify_session_complete boolean not null default true,
  notify_break_reminders boolean not null default true,
  notify_task_reminders boolean not null default true,
  notify_exam_reminders boolean not null default true,
  notify_revision_reminders boolean not null default true,
  revision_reminder_time time not null default '19:00',
  week_starts_on smallint not null default 1 check (week_starts_on in (0, 1, 6)),
  streak_threshold_minutes smallint not null default 10 check (streak_threshold_minutes between 1 and 600),
  dashboard_layout jsonb not null default '[]'::jsonb check (jsonb_typeof(dashboard_layout) = 'array'),
  ai_data_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create the profile + preferences rows when someone signs up (email or OAuth).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_tz text := coalesce(nullif(v_meta ->> 'time_zone', ''), 'UTC');
  v_name text := left(coalesce(nullif(btrim(v_meta ->> 'full_name'), ''), nullif(btrim(v_meta ->> 'name'), ''), ''), 120);
  v_avatar text := nullif(v_meta ->> 'avatar_url', '');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'UTC';
  end if;
  if v_avatar is not null and (char_length(v_avatar) > 2048 or v_avatar !~ '^https://') then
    v_avatar := null;
  end if;

  insert into public.profiles (id, full_name, avatar_url, time_zone)
  values (new.id, v_name, v_avatar, v_tz)
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Academic workspace ───────────────────────────────────────────────────────
-- Optional grouping such as "MCA Semester 4".
create table public.subject_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  position integer not null default 0,
  is_collapsed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index subject_groups_unique_name on public.subject_groups (user_id, lower(btrim(name)));

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  group_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  code text check (char_length(code) <= 40),
  description text check (char_length(description) <= 2000),
  color text not null default 'teal' check (color ~ '^[a-z]{3,20}$'),
  icon text not null default 'book-open' check (icon ~ '^[a-z0-9-]{1,40}$'),
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  archived_at timestamptz,
  position integer not null default 0,
  deleted_at timestamptz,
  trash_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (group_id, user_id) references public.subject_groups (id, user_id) on delete set null (group_id)
);
create unique index subjects_unique_name on public.subjects
  (user_id, coalesce(group_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)))
  where deleted_at is null;
create index subjects_user_idx on public.subjects (user_id, position) where deleted_at is null;
create index subjects_group_idx on public.subjects (group_id);
create index subjects_trash_idx on public.subjects (trash_batch_id) where trash_batch_id is not null;

-- Unlimited nesting: a cycle check plus a 64-level safety cap that only protects the database.
create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  parent_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  color text check (color ~ '^[a-z]{3,20}$'),
  is_favorite boolean not null default false,
  is_private boolean not null default false,
  position integer not null default 0,
  deleted_at timestamptz,
  trash_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (id, subject_id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete cascade on update cascade,
  -- Same subject as the parent; moving a folder to another subject cascades to its whole subtree.
  foreign key (parent_id, subject_id, user_id) references public.folders (id, subject_id, user_id)
    on delete cascade on update cascade
);
create unique index folders_unique_sibling_name on public.folders
  (user_id, subject_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)))
  where deleted_at is null;
create index folders_subject_idx on public.folders (subject_id, parent_id) where deleted_at is null;
create index folders_parent_idx on public.folders (parent_id);
create index folders_user_idx on public.folders (user_id);
create index folders_trash_idx on public.folders (trash_batch_id) where trash_batch_id is not null;
create index folders_name_trgm on public.folders using gin (name extensions.gin_trgm_ops);

create or replace function public.folders_validate_tree()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cursor uuid := new.parent_id;
  v_depth integer := 0;
begin
  if new.parent_id is null then
    return new;
  end if;
  if new.parent_id = new.id then
    raise exception 'A folder cannot be placed inside itself' using errcode = '23514';
  end if;
  while v_cursor is not null loop
    v_depth := v_depth + 1;
    if v_depth > 64 then
      raise exception 'Folders can be nested at most 64 levels deep' using errcode = '23514';
    end if;
    if v_cursor = new.id then
      raise exception 'A folder cannot be moved into one of its own subfolders' using errcode = '23514';
    end if;
    select f.parent_id into v_cursor from public.folders f where f.id = v_cursor;
  end loop;
  return new;
end;
$$;

create trigger folders_validate_tree
  before insert or update of parent_id on public.folders
  for each row execute function public.folders_validate_tree();

-- ── Documents ────────────────────────────────────────────────────────────────
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  folder_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 255),
  storage_path text not null unique check (char_length(storage_path) between 1 and 1024),
  mime_type text not null check (char_length(mime_type) between 1 and 255),
  file_extension text not null check (file_extension ~ '^[a-z0-9]{1,10}$'),
  kind text not null check (kind in ('pdf', 'word', 'presentation', 'spreadsheet', 'text', 'image', 'audio', 'other')),
  size_bytes bigint not null check (size_bytes >= 0),
  content_hash text check (content_hash ~ '^[a-f0-9]{64}$'),
  page_count integer check (page_count >= 0),
  extracted_text text,
  text_source text check (text_source in ('pdf', 'ocr', 'plain', 'transcript')),
  source text not null default 'upload'
    check (source in ('upload', 'scan', 'pdf_tool', 'conversion', 'note_export', 'recording', 'ai')),
  is_favorite boolean not null default false,
  last_opened_at timestamptz,
  deleted_at timestamptz,
  trash_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', left(coalesce(extracted_text, ''), 400000)), 'C')
  ) stored,
  unique (id, user_id),
  check (folder_id is null or subject_id is not null),
  check (storage_path like (user_id::text || '/%')),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete cascade on update cascade,
  foreign key (folder_id, subject_id, user_id) references public.folders (id, subject_id, user_id)
    on delete cascade on update cascade
);
create index documents_user_recent_idx on public.documents (user_id, created_at desc) where deleted_at is null;
create index documents_user_opened_idx on public.documents (user_id, last_opened_at desc nulls last) where deleted_at is null;
create index documents_subject_idx on public.documents (subject_id) where deleted_at is null;
create index documents_folder_idx on public.documents (folder_id) where deleted_at is null;
create index documents_hash_idx on public.documents (user_id, content_hash) where content_hash is not null;
create index documents_trash_idx on public.documents (trash_batch_id) where trash_batch_id is not null;
create index documents_search_idx on public.documents using gin (search_vector);
create index documents_name_trgm on public.documents using gin (name extensions.gin_trgm_ops);

-- ── Notes ────────────────────────────────────────────────────────────────────
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  folder_id uuid,
  note_type text not null default 'text' check (note_type in ('text', 'handwritten')),
  title text not null default 'Untitled note' check (char_length(btrim(title)) between 1 and 300),
  content jsonb check (content is null or (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 4000000)),
  content_text text not null default '' check (octet_length(content_text) <= 2000000),
  word_count integer not null default 0 check (word_count >= 0),
  page_count integer not null default 0 check (page_count >= 0),
  is_favorite boolean not null default false,
  version integer not null default 1 check (version >= 1),
  last_edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  trash_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', left(coalesce(content_text, ''), 400000)), 'B')
  ) stored,
  unique (id, user_id),
  check (folder_id is null or subject_id is not null),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete cascade on update cascade,
  foreign key (folder_id, subject_id, user_id) references public.folders (id, subject_id, user_id)
    on delete cascade on update cascade
);
create index notes_user_recent_idx on public.notes (user_id, last_edited_at desc) where deleted_at is null;
create index notes_subject_idx on public.notes (subject_id) where deleted_at is null;
create index notes_folder_idx on public.notes (folder_id) where deleted_at is null;
create index notes_trash_idx on public.notes (trash_batch_id) where trash_batch_id is not null;
create index notes_search_idx on public.notes using gin (search_vector);
create index notes_title_trgm on public.notes using gin (title extensions.gin_trgm_ops);

-- Handwritten pages (strokes stored as JSON in a fixed virtual coordinate space).
create table public.note_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null,
  page_number integer not null check (page_number between 1 and 500),
  template text not null default 'blank' check (template in ('blank', 'ruled', 'grid', 'dotted')),
  width integer not null default 1240 check (width between 100 and 10000),
  height integer not null default 1754 check (height between 100 and 10000),
  strokes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(strokes) = 'array' and octet_length(strokes::text) <= 8000000),
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint note_pages_unique_number unique (note_id, page_number) deferrable initially immediate,
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade
);
create index note_pages_user_idx on public.note_pages (user_id);

create table public.note_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null,
  version integer not null,
  title text not null,
  content jsonb,
  content_text text not null default '',
  pages jsonb,
  reason text not null default 'auto' check (reason in ('auto', 'manual', 'restore', 'conflict')),
  created_at timestamptz not null default now(),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade
);
create index note_versions_note_idx on public.note_versions (note_id, created_at desc);
create index note_versions_user_idx on public.note_versions (user_id);

-- Keep the 50 most recent versions per note.
create or replace function public.note_versions_prune()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.note_versions v
  where v.note_id = new.note_id
    and v.id in (
      select id from public.note_versions
      where note_id = new.note_id
      order by created_at desc
      offset 50
    );
  return null;
end;
$$;

create trigger note_versions_prune
  after insert on public.note_versions
  for each row execute function public.note_versions_prune();

-- ── Recycle bin ──────────────────────────────────────────────────────────────
-- One batch per user action ("delete folder X" puts X and everything inside it in one batch).
create table public.trash_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('subject', 'folder', 'document', 'note', 'flashcard_deck')),
  item_id uuid not null,
  item_name text not null,
  subject_id uuid,
  folder_id uuid,
  item_count integer not null default 1 check (item_count >= 1),
  created_at timestamptz not null default now()
);
create index trash_batches_user_idx on public.trash_batches (user_id, created_at desc);

-- Files whose database rows were deleted; the owner's client (or a scheduled job)
-- removes them through the Storage API, which is the only supported way to delete objects.
-- No foreign key on user_id: rows must survive account deletion so the files can still be removed.
create table public.storage_deletion_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  bucket_id text not null check (bucket_id in ('avatars', 'documents', 'note-assets')),
  path text not null check (char_length(path) between 1 and 1024),
  is_prefix boolean not null default false,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
create index storage_deletion_queue_user_idx on public.storage_deletion_queue (user_id, id);

create or replace function public.enqueue_document_file_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.storage_deletion_queue (user_id, bucket_id, path)
  values (old.user_id, 'documents', old.storage_path);
  return old;
end;
$$;

create trigger documents_enqueue_file_delete
  after delete on public.documents
  for each row execute function public.enqueue_document_file_delete();

create or replace function public.enqueue_note_assets_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.storage_deletion_queue (user_id, bucket_id, path, is_prefix)
  values (old.user_id, 'note-assets', old.user_id::text || '/notes/' || old.id::text, true);
  return old;
end;
$$;

create trigger notes_enqueue_assets_delete
  after delete on public.notes
  for each row execute function public.enqueue_note_assets_delete();

-- Storage quota, enforced on insert (trashed files still occupy storage until purged).
create or replace function public.documents_enforce_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used bigint;
  v_quota bigint := coalesce(public.app_setting_bigint('storage_quota_bytes'), 524288000);
  v_max bigint := coalesce(public.app_setting_bigint('max_upload_bytes'), 52428800);
begin
  if new.size_bytes > v_max then
    raise exception 'File is larger than the % MB upload limit', v_max / 1048576
      using errcode = 'P0001', hint = 'file_too_large';
  end if;
  select coalesce(sum(d.size_bytes), 0) into v_used from public.documents d where d.user_id = new.user_id;
  if v_used + new.size_bytes > v_quota then
    raise exception 'Storage quota exceeded' using errcode = 'P0001', hint = 'quota_exceeded';
  end if;
  return new;
end;
$$;

create trigger documents_enforce_quota
  before insert on public.documents
  for each row execute function public.documents_enforce_quota();

-- ── Row level security, grants and updated_at triggers ───────────────────────
do $$
declare
  t text;
  owner_tables text[] := array[
    'subject_groups', 'subjects', 'folders', 'documents', 'notes', 'note_pages', 'note_versions'
  ];
  touch_tables text[] := array[
    'profiles', 'user_preferences', 'subject_groups', 'subjects', 'folders', 'documents', 'notes', 'note_pages'
  ];
begin
  foreach t in array owner_tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t || '_delete_own', t);
  end loop;

  foreach t in array touch_tables loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- profiles: id is the user id.
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon;
grant select, insert, update on table public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_own on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

alter table public.user_preferences enable row level security;
revoke all on table public.user_preferences from anon;
grant select, insert, update on table public.user_preferences to authenticated;
create policy user_preferences_select_own on public.user_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy user_preferences_insert_own on public.user_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy user_preferences_update_own on public.user_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Trash batches are created and removed only by the trash functions; users can read theirs.
alter table public.trash_batches enable row level security;
revoke all on table public.trash_batches from anon;
grant select on table public.trash_batches to authenticated;
create policy trash_batches_select_own on public.trash_batches for select to authenticated using ((select auth.uid()) = user_id);

-- Users can read and acknowledge (delete) their own pending file deletions.
alter table public.storage_deletion_queue enable row level security;
revoke all on table public.storage_deletion_queue from anon;
grant select, delete on table public.storage_deletion_queue to authenticated;
create policy storage_deletion_queue_select_own on public.storage_deletion_queue for select to authenticated using ((select auth.uid()) = user_id);
create policy storage_deletion_queue_delete_own on public.storage_deletion_queue for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.app_settings from anon, authenticated;
grant select on table public.app_settings to anon, authenticated;

-- ── Storage buckets (all private) ────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('documents', 'documents', false, 52428800, array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg', 'image/png', 'image/webp',
    'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav'
  ]),
  ('note-assets', 'note-assets', false, 20971520, array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav'
  ])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Objects live under "<user id>/..." and only their owner can touch them.
create policy pulsera_files_select_own on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'documents', 'note-assets')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pulsera_files_insert_own on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'documents', 'note-assets')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pulsera_files_update_own on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'documents', 'note-assets')
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('avatars', 'documents', 'note-assets')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pulsera_files_delete_own on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'documents', 'note-assets')
         and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Trigger/utility functions are not meant to be called through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.note_versions_prune() from public, anon, authenticated;
revoke execute on function public.enqueue_document_file_delete() from public, anon, authenticated;
revoke execute on function public.enqueue_note_assets_delete() from public, anon, authenticated;
revoke execute on function public.documents_enforce_quota() from public, anon, authenticated;
