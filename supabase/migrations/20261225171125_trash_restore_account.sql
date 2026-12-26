-- =============================================================================
-- Pulsera · 0004 · Recycle bin restore/purge, account deletion, rate limits and
--                  foreign-key indexes
--
-- Least privilege: the recycle-bin functions run as the caller (SECURITY INVOKER),
-- so row level security applies to every statement inside them. Only
-- consume_rate_limit (users must not be able to reset their own counters),
-- delete_my_account (needs auth.users) and purge_expired_trash (scheduled job,
-- never exposed) run with elevated rights.
-- =============================================================================

-- ── Recycle bin ──────────────────────────────────────────────────────────────
grant insert, delete on table public.trash_batches to authenticated;
create policy trash_batches_insert_own on public.trash_batches for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy trash_batches_delete_own on public.trash_batches for delete to authenticated
  using ((select auth.uid()) = user_id);

alter function public.trash_item(text, uuid) security invoker;

-- Returns {item_type, item_id, moved, renamed_to}. "moved" means the item went back
-- to the subject root (or to Unfiled) because its old parent is still in the bin.
create or replace function public.restore_trash_batch(p_batch uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  b public.trash_batches%rowtype;
  v_base text;
  v_name text;
  v_attempt integer := 1;
  v_moved boolean := false;
  v_subject_gone boolean;
  v_folder_gone boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select * into b from public.trash_batches where id = p_batch and user_id = v_uid;
  if not found then
    raise exception 'This item is no longer in the recycle bin' using errcode = 'P0002';
  end if;

  if b.item_type = 'subject' then
    select s.name into v_base from public.subjects s where s.id = b.item_id and s.user_id = v_uid;
    loop
      begin
        update public.subjects set deleted_at = null, trash_batch_id = null
         where trash_batch_id = p_batch and user_id = v_uid;
        exit;
      exception when unique_violation then
        -- A live subject took the name meanwhile: restore as "Name (2)", "Name (3)", ...
        v_attempt := v_attempt + 1;
        if v_attempt > 20 then
          raise;
        end if;
        v_name := left(v_base, 110) || ' (' || v_attempt || ')';
        update public.subjects set name = v_name where id = b.item_id and user_id = v_uid;
      end;
    end loop;
    update public.folders set deleted_at = null, trash_batch_id = null
     where trash_batch_id = p_batch and user_id = v_uid;

  elsif b.item_type = 'folder' then
    if exists (
      select 1 from public.folders f join public.subjects s on s.id = f.subject_id
       where f.id = b.item_id and s.deleted_at is not null
    ) then
      raise exception 'Restore the subject this folder belongs to first'
        using errcode = 'P0001', hint = 'restore_subject_first';
    end if;
    update public.folders f set parent_id = null
     where f.id = b.item_id and f.user_id = v_uid and f.parent_id is not null
       and exists (select 1 from public.folders p where p.id = f.parent_id and p.deleted_at is not null);
    v_moved := found;
    select f.name into v_base from public.folders f where f.id = b.item_id and f.user_id = v_uid;
    loop
      begin
        update public.folders set deleted_at = null, trash_batch_id = null
         where trash_batch_id = p_batch and user_id = v_uid;
        exit;
      exception when unique_violation then
        v_attempt := v_attempt + 1;
        if v_attempt > 20 then
          raise;
        end if;
        v_name := left(v_base, 110) || ' (' || v_attempt || ')';
        update public.folders set name = v_name where id = b.item_id and user_id = v_uid;
      end;
    end loop;

  elsif b.item_type = 'document' then
    select exists (select 1 from public.documents d join public.subjects s on s.id = d.subject_id
                    where d.id = b.item_id and s.deleted_at is not null),
           exists (select 1 from public.documents d join public.folders f on f.id = d.folder_id
                    where d.id = b.item_id and f.deleted_at is not null)
      into v_subject_gone, v_folder_gone;
    if v_subject_gone then
      update public.documents set subject_id = null, folder_id = null where id = b.item_id and user_id = v_uid;
      v_moved := true;
    elsif v_folder_gone then
      update public.documents set folder_id = null where id = b.item_id and user_id = v_uid;
      v_moved := true;
    end if;

  elsif b.item_type = 'note' then
    select exists (select 1 from public.notes n join public.subjects s on s.id = n.subject_id
                    where n.id = b.item_id and s.deleted_at is not null),
           exists (select 1 from public.notes n join public.folders f on f.id = n.folder_id
                    where n.id = b.item_id and f.deleted_at is not null)
      into v_subject_gone, v_folder_gone;
    if v_subject_gone then
      update public.notes set subject_id = null, folder_id = null where id = b.item_id and user_id = v_uid;
      v_moved := true;
    elsif v_folder_gone then
      update public.notes set folder_id = null where id = b.item_id and user_id = v_uid;
      v_moved := true;
    end if;

  elsif b.item_type = 'flashcard_deck' then
    update public.flashcard_decks set deleted_at = null, trash_batch_id = null
     where trash_batch_id = p_batch and user_id = v_uid;
  end if;

  -- Everything that was trashed together comes back together.
  update public.documents set deleted_at = null, trash_batch_id = null where trash_batch_id = p_batch and user_id = v_uid;
  update public.notes set deleted_at = null, trash_batch_id = null where trash_batch_id = p_batch and user_id = v_uid;
  delete from public.trash_batches where id = p_batch and user_id = v_uid;

  return jsonb_build_object('item_type', b.item_type, 'item_id', b.item_id, 'moved', v_moved, 'renamed_to', v_name);
end;
$$;

create or replace function public.purge_trash_batch(p_batch uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.trash_batches where id = p_batch and user_id = v_uid) then
    raise exception 'This item is no longer in the recycle bin' using errcode = 'P0002';
  end if;

  delete from public.documents where trash_batch_id = p_batch and user_id = v_uid;
  delete from public.notes where trash_batch_id = p_batch and user_id = v_uid;
  delete from public.folders where trash_batch_id = p_batch and user_id = v_uid;
  delete from public.subjects where trash_batch_id = p_batch and user_id = v_uid;
  delete from public.flashcard_decks where trash_batch_id = p_batch and user_id = v_uid;
  delete from public.trash_batches where id = p_batch and user_id = v_uid;

  -- Batches whose root item vanished through a cascade (e.g. its subject was purged).
  delete from public.trash_batches tb
   where tb.user_id = v_uid
     and not exists (select 1 from public.subjects x where x.id = tb.item_id and x.trash_batch_id = tb.id)
     and not exists (select 1 from public.folders x where x.id = tb.item_id and x.trash_batch_id = tb.id)
     and not exists (select 1 from public.documents x where x.id = tb.item_id and x.trash_batch_id = tb.id)
     and not exists (select 1 from public.notes x where x.id = tb.item_id and x.trash_batch_id = tb.id)
     and not exists (select 1 from public.flashcard_decks x where x.id = tb.item_id and x.trash_batch_id = tb.id);
end;
$$;

create or replace function public.empty_trash()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_batches integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select count(*) into v_batches from public.trash_batches where user_id = v_uid;
  delete from public.documents where user_id = v_uid and deleted_at is not null;
  delete from public.notes where user_id = v_uid and deleted_at is not null;
  delete from public.folders where user_id = v_uid and deleted_at is not null;
  delete from public.subjects where user_id = v_uid and deleted_at is not null;
  delete from public.flashcard_decks where user_id = v_uid and deleted_at is not null;
  delete from public.trash_batches where user_id = v_uid;
  return v_batches;
end;
$$;

-- Scheduled job (runs as the database owner, never through the API).
create or replace function public.purge_expired_trash()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer := coalesce(public.app_setting_bigint('trash_retention_days'), 30)::integer;
  v_cutoff timestamptz := now() - make_interval(days => v_days);
  v_count integer;
begin
  select count(*) into v_count from public.trash_batches where created_at < v_cutoff;
  delete from public.documents where deleted_at < v_cutoff;
  delete from public.notes where deleted_at < v_cutoff;
  delete from public.folders where deleted_at < v_cutoff;
  delete from public.subjects where deleted_at < v_cutoff;
  delete from public.flashcard_decks where deleted_at < v_cutoff;
  delete from public.trash_batches where created_at < v_cutoff;
  return v_count;
end;
$$;

-- ── Account deletion ─────────────────────────────────────────────────────────
-- The client first removes every file under "<user id>/" through the Storage API
-- (SQL cannot delete storage objects), then calls this. Deleting the auth user
-- cascades to every user-owned table.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = v_uid;
  -- The cascade queued the (already removed) files again; nothing is left to clean up.
  delete from public.storage_deletion_queue where user_id = v_uid;
end;
$$;

revoke execute on function public.restore_trash_batch(uuid) from public, anon;
revoke execute on function public.purge_trash_batch(uuid) from public, anon;
revoke execute on function public.empty_trash() from public, anon;
revoke execute on function public.purge_expired_trash() from public, anon, authenticated;
revoke execute on function public.delete_my_account() from public, anon;

grant execute on function public.restore_trash_batch(uuid) to authenticated;
grant execute on function public.purge_trash_batch(uuid) to authenticated;
grant execute on function public.empty_trash() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- ── Rate limits ──────────────────────────────────────────────────────────────
-- Limits are defined here, not by the caller, so a client cannot pick its own or
-- create unbounded rows. A refused request does not count against the user.
drop function if exists public.consume_rate_limit(text, integer, integer);

create or replace function public.consume_rate_limit(p_bucket text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rules jsonb;
  v_rule jsonb;
  v_window integer;
  v_limit integer;
  v_start timestamptz;
  v_count integer;
  v_retry integer := 0;
  v_allowed boolean := true;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  v_rules := case p_bucket
    when 'ai' then '[{"window": 300, "limit": 20}, {"window": 86400, "limit": 200}]'::jsonb
    when 'ai_heavy' then '[{"window": 3600, "limit": 15}, {"window": 86400, "limit": 60}]'::jsonb
    when 'transcribe' then '[{"window": 3600, "limit": 10}, {"window": 86400, "limit": 40}]'::jsonb
    when 'convert' then '[{"window": 3600, "limit": 30}, {"window": 86400, "limit": 100}]'::jsonb
    when 'export' then '[{"window": 3600, "limit": 10}]'::jsonb
    else null
  end;
  if v_rules is null then
    raise exception 'Unknown rate limit bucket: %', p_bucket using errcode = '22023';
  end if;

  begin
    for v_rule in select value from jsonb_array_elements(v_rules) loop
      v_window := (v_rule ->> 'window')::integer;
      v_limit := (v_rule ->> 'limit')::integer;
      v_start := to_timestamp(floor(extract(epoch from now()) / v_window) * v_window);

      insert into public.rate_limits as r (user_id, bucket, window_start, request_count)
      values (v_uid, p_bucket || ':' || v_window, v_start, 1)
      on conflict (user_id, bucket, window_start)
      do update set request_count = r.request_count + 1
      returning r.request_count into v_count;

      if v_count > v_limit then
        v_allowed := false;
        v_retry := greatest(v_retry,
          ceil(extract(epoch from (v_start + make_interval(secs => v_window) - now())))::integer);
      end if;
    end loop;
    if not v_allowed then
      raise exception 'rate limited' using errcode = 'PT429';  -- rolls back the increments
    end if;
  exception when sqlstate 'PT429' then
    null;
  end;

  if random() < 0.05 then
    delete from public.rate_limits where user_id = v_uid and window_start < now() - interval '2 days';
  end if;

  return jsonb_build_object('allowed', v_allowed, 'retry_after_seconds', v_retry);
end;
$$;
revoke execute on function public.consume_rate_limit(text) from public, anon;
grant execute on function public.consume_rate_limit(text) to authenticated;

-- Counters are only reachable through consume_rate_limit.
create policy rate_limits_no_direct_access on public.rate_limits for all to authenticated
  using (false) with check (false);

-- ── Foreign-key indexes ──────────────────────────────────────────────────────
-- Every composite foreign key (parent_id, user_id) gets an index that starts with
-- exactly those columns. They are not partial: cascades must also find rows that
-- are in the recycle bin.
drop index if exists public.documents_subject_idx;
drop index if exists public.documents_folder_idx;
create index documents_subject_idx on public.documents (subject_id, user_id);
create index documents_folder_idx on public.documents (folder_id, subject_id, user_id);

drop index if exists public.notes_subject_idx;
drop index if exists public.notes_folder_idx;
create index notes_subject_idx on public.notes (subject_id, user_id);
create index notes_folder_idx on public.notes (folder_id, subject_id, user_id);

drop index if exists public.folders_subject_idx;
drop index if exists public.folders_parent_idx;
create index folders_subject_idx on public.folders (subject_id, user_id);
create index folders_parent_idx on public.folders (parent_id, subject_id, user_id);

drop index if exists public.subjects_group_idx;
create index subjects_group_idx on public.subjects (group_id, user_id);

drop index if exists public.note_versions_note_idx;
create index note_versions_note_idx on public.note_versions (note_id, user_id, created_at desc);

alter table public.note_pages drop constraint note_pages_unique_number;
alter table public.note_pages add constraint note_pages_unique_number
  unique (note_id, user_id, page_number) deferrable initially immediate;

drop index if exists public.tasks_subject_idx;
create index tasks_subject_idx on public.tasks (subject_id, user_id);

alter table public.task_completions drop constraint task_completions_task_id_occurrence_date_key;
alter table public.task_completions add constraint task_completions_unique_occurrence
  unique (task_id, user_id, occurrence_date);

drop index if exists public.exams_subject_idx;
create index exams_subject_idx on public.exams (subject_id, user_id);

drop index if exists public.study_sessions_subject_idx;
drop index if exists public.study_sessions_task_idx;
create index study_sessions_subject_idx on public.study_sessions (subject_id, user_id);
create index study_sessions_task_idx on public.study_sessions (task_id, user_id);

drop index if exists public.study_goals_subject_idx;
create index study_goals_subject_idx on public.study_goals (subject_id, user_id);

drop index if exists public.flashcard_decks_subject_idx;
create index flashcard_decks_subject_idx on public.flashcard_decks (subject_id, user_id);

drop index if exists public.flashcards_deck_idx;
create index flashcards_deck_idx on public.flashcards (deck_id, user_id);

drop index if exists public.flashcard_reviews_card_idx;
drop index if exists public.flashcard_reviews_deck_idx;
create index flashcard_reviews_card_idx on public.flashcard_reviews (card_id, user_id);
create index flashcard_reviews_deck_idx on public.flashcard_reviews (deck_id, user_id);

drop index if exists public.practice_tests_subject_idx;
create index practice_tests_subject_idx on public.practice_tests (subject_id, user_id);

drop index if exists public.practice_attempts_test_idx;
create index practice_attempts_test_idx on public.practice_attempts (test_id, user_id, created_at desc);

drop index if exists public.ai_conversations_subject_idx;
create index ai_conversations_subject_idx on public.ai_conversations (subject_id, user_id);

drop index if exists public.ai_messages_conversation_idx;
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, user_id, created_at);

drop index if exists public.bookmarks_document_idx;
drop index if exists public.bookmarks_subject_idx;
create index bookmarks_document_idx on public.bookmarks (document_id, user_id);
create index bookmarks_subject_idx on public.bookmarks (subject_id, user_id);

drop index if exists public.conversion_history_output_idx;
create index conversion_history_output_idx on public.document_conversion_history (output_document_id, user_id);
