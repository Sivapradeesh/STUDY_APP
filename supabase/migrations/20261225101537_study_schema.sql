-- =============================================================================
-- Pulsera · 0002 · Study schema
-- Planner (tasks, recurring completions, exams), focus sessions, goals, journal,
-- revision (flashcards, reviews, practice tests), AI history, notifications,
-- achievements, challenges, bookmarks, conversion history and rate limits.
-- =============================================================================

-- ── Planner ──────────────────────────────────────────────────────────────────
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  description text check (char_length(description) <= 5000),
  task_type text not null default 'task'
    check (task_type in ('task', 'assignment', 'project', 'study', 'revision', 'reading', 'lab', 'other')),
  priority smallint not null default 2 check (priority between 1 and 4),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  due_date date,
  due_time time,
  reminder_at timestamptz,
  reminder_sent_at timestamptz,
  -- RFC 5545 RRULE body, e.g. "FREQ=WEEKLY;BYDAY=MO,WE". DTSTART is due_date.
  recurrence_rule text check (char_length(recurrence_rule) <= 500 and recurrence_rule ~ '^(RRULE:)?FREQ=[A-Z]+'),
  estimated_minutes integer check (estimated_minutes between 1 and 10000),
  completed_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (due_time is null or due_date is not null),
  check (recurrence_rule is null or due_date is not null),
  check ((status = 'done') = (completed_at is not null)),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index tasks_user_due_idx on public.tasks (user_id, status, due_date);
create index tasks_subject_idx on public.tasks (subject_id);
create index tasks_reminder_idx on public.tasks (reminder_at) where reminder_at is not null and reminder_sent_at is null;
create index tasks_title_trgm on public.tasks using gin (title extensions.gin_trgm_ops);

-- One row per completed occurrence of a recurring task.
create table public.task_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null,
  occurrence_date date not null,
  completed_at timestamptz not null default now(),
  unique (task_id, occurrence_date),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);
create index task_completions_user_idx on public.task_completions (user_id, completed_at desc);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  exam_type text not null default 'exam'
    check (exam_type in ('exam', 'midterm', 'final', 'unit_test', 'quiz', 'viva', 'practical', 'entrance', 'other')),
  exam_date date not null,
  start_time time,
  duration_minutes integer check (duration_minutes between 1 and 1440),
  location text check (char_length(location) <= 200),
  syllabus text check (char_length(syllabus) <= 5000),
  reminder_days integer[] not null default '{7,1}'
    check (cardinality(reminder_days) <= 5 and 0 <= all (reminder_days) and 60 >= all (reminder_days)),
  reminders_sent integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index exams_user_date_idx on public.exams (user_id, exam_date);
create index exams_subject_idx on public.exams (subject_id);

-- ── Focus sessions & goals ───────────────────────────────────────────────────
-- Timer state is timestamp based: elapsed = accumulated_seconds + (now - running_since).
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  task_id uuid,
  mode text not null check (mode in ('pomodoro', 'custom', 'stopwatch', 'countdown')),
  kind text not null default 'focus' check (kind in ('focus', 'short_break', 'long_break')),
  status text not null default 'running' check (status in ('running', 'paused', 'completed', 'stopped', 'abandoned')),
  planned_seconds integer check (planned_seconds between 1 and 86400),
  started_at timestamptz not null default now(),
  running_since timestamptz,
  accumulated_seconds integer not null default 0 check (accumulated_seconds between 0 and 172800),
  ended_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 172800),
  pause_count integer not null default 0 check (pause_count >= 0),
  interruption_count integer not null default 0 check (interruption_count >= 0),
  interruption_seconds integer not null default 0 check (interruption_seconds >= 0),
  cycle_number smallint check (cycle_number between 1 and 100),
  note text check (char_length(note) <= 2000),
  device_id text check (char_length(device_id) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'running' or running_since is not null),
  check ((status in ('completed', 'stopped', 'abandoned')) = (ended_at is not null)),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id)
);
-- At most one running or paused session per user (enables recovery on any device).
create unique index study_sessions_one_active on public.study_sessions (user_id) where status in ('running', 'paused');
create index study_sessions_user_started_idx on public.study_sessions (user_id, started_at desc);
create index study_sessions_subject_idx on public.study_sessions (subject_id);
create index study_sessions_task_idx on public.study_sessions (task_id);

create table public.study_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  period text not null check (period in ('daily', 'weekly', 'monthly')),
  target_minutes integer not null check (target_minutes between 1 and 20000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete cascade
);
create unique index study_goals_unique_active on public.study_goals
  (user_id, period, coalesce(subject_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where is_active;
create index study_goals_subject_idx on public.study_goals (subject_id);

create table public.study_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  focus_rating smallint check (focus_rating between 1 and 5),
  content text not null default '' check (char_length(content) <= 20000),
  highlights text check (char_length(highlights) <= 5000),
  distractions text check (char_length(distractions) <= 5000),
  tomorrow_plan text check (char_length(tomorrow_plan) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

-- ── Revision ─────────────────────────────────────────────────────────────────
create table public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text check (char_length(description) <= 1000),
  color text not null default 'teal' check (color ~ '^[a-z]{3,20}$'),
  deleted_at timestamptz,
  trash_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index flashcard_decks_user_idx on public.flashcard_decks (user_id) where deleted_at is null;
create index flashcard_decks_subject_idx on public.flashcard_decks (subject_id);
create index flashcard_decks_trash_idx on public.flashcard_decks (trash_batch_id) where trash_batch_id is not null;

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deck_id uuid not null,
  front text not null check (char_length(btrim(front)) between 1 and 5000),
  back text not null check (char_length(btrim(back)) between 1 and 10000),
  explanation text check (char_length(explanation) <= 10000),
  front_image_path text check (char_length(front_image_path) <= 1024),
  back_image_path text check (char_length(back_image_path) <= 1024),
  source text not null default 'manual' check (source in ('manual', 'ai', 'import')),
  -- Spaced-repetition state (SM-2 family; see src/lib/domain/srs.ts).
  state text not null default 'new' check (state in ('new', 'learning', 'review', 'relearning')),
  ease_factor real not null default 2.5 check (ease_factor between 1.3 and 5),
  interval_days real not null default 0 check (interval_days >= 0),
  repetitions integer not null default 0 check (repetitions >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  correct_count integer not null default 0 check (correct_count >= 0),
  incorrect_count integer not null default 0 check (incorrect_count >= 0),
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(front, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(back, '')), 'B')
  ) stored,
  unique (id, user_id),
  foreign key (deck_id, user_id) references public.flashcard_decks (id, user_id) on delete cascade
);
create index flashcards_deck_idx on public.flashcards (deck_id);
create index flashcards_user_due_idx on public.flashcards (user_id, due_at) where not is_suspended;
create index flashcards_search_idx on public.flashcards using gin (search_vector);

create table public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  deck_id uuid not null,
  rating smallint not null check (rating between 1 and 4),
  was_correct boolean not null,
  reviewed_at timestamptz not null default now(),
  duration_ms integer check (duration_ms between 0 and 3600000),
  interval_before real,
  interval_after real,
  ease_after real,
  foreign key (card_id, user_id) references public.flashcards (id, user_id) on delete cascade,
  foreign key (deck_id, user_id) references public.flashcard_decks (id, user_id) on delete cascade
);
create index flashcard_reviews_user_idx on public.flashcard_reviews (user_id, reviewed_at desc);
create index flashcard_reviews_card_idx on public.flashcard_reviews (card_id);
create index flashcard_reviews_deck_idx on public.flashcard_reviews (deck_id);

create table public.practice_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (char_length(description) <= 2000),
  source text not null default 'ai' check (source in ('ai', 'manual')),
  source_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(source_refs) = 'array'),
  -- [{ id, type: 'mcq'|'true_false'|'short', prompt, options[], answer, explanation }]
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 200),
  time_limit_seconds integer check (time_limit_seconds between 30 and 36000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index practice_tests_user_idx on public.practice_tests (user_id, created_at desc);
create index practice_tests_subject_idx on public.practice_tests (subject_id);

create table public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  test_id uuid not null,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  score integer not null default 0 check (score >= 0),
  max_score integer not null check (max_score >= 1),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duration_seconds integer check (duration_seconds >= 0),
  created_at timestamptz not null default now(),
  check (score <= max_score),
  foreign key (test_id, user_id) references public.practice_tests (id, user_id) on delete cascade
);
create index practice_attempts_test_idx on public.practice_attempts (test_id, created_at desc);
create index practice_attempts_user_idx on public.practice_attempts (user_id, created_at desc);

-- ── AI assistant history ─────────────────────────────────────────────────────
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'New conversation' check (char_length(btrim(title)) between 1 and 200),
  subject_id uuid,
  -- Selected study material: { subjectId?, folderIds[], documentIds[], noteIds[] }
  context jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object'),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, last_message_at desc);
create index ai_conversations_subject_idx on public.ai_conversations (subject_id);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 100000),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);
create index ai_messages_user_idx on public.ai_messages (user_id);

-- ── Notifications ────────────────────────────────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'task_reminder', 'exam_reminder', 'revision_reminder', 'session_complete', 'achievement', 'challenge', 'system'
  )),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text check (char_length(body) <= 1000),
  url text check (url is null or (url ~ '^/' and char_length(url) <= 500)),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) <= 255),
  auth text not null check (char_length(auth) <= 255),
  user_agent text check (char_length(user_agent) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ── Motivation ───────────────────────────────────────────────────────────────
-- Unlocked only by public.evaluate_achievements() (security definer), never directly by clients.
create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{1,64}$'),
  unlocked_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  unique (user_id, code)
);

create table public.daily_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_date date not null,
  code text not null check (code ~ '^[a-z0-9_]{1,64}$'),
  target integer not null check (target >= 1),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, challenge_date, code)
);

-- ── Bookmarks & conversion history ───────────────────────────────────────────
create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('pdf_page', 'website', 'youtube')),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 2048)),
  document_id uuid,
  page_number integer check (page_number between 1 and 100000),
  youtube_video_id text check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  start_seconds integer check (start_seconds >= 0),
  note text check (char_length(note) <= 2000),
  subject_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'pdf_page' and document_id is not null and page_number is not null) or
    (kind = 'website' and url is not null) or
    (kind = 'youtube' and youtube_video_id is not null)
  ),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade,
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);
create index bookmarks_user_idx on public.bookmarks (user_id, created_at desc);
create index bookmarks_document_idx on public.bookmarks (document_id);
create index bookmarks_subject_idx on public.bookmarks (subject_id);

create table public.document_conversion_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  operation text not null check (operation ~ '^[a-z0-9_]{2,40}$'),
  status text not null check (status in ('completed', 'failed')),
  input_names text[] not null default '{}',
  input_document_ids uuid[] not null default '{}',
  output_document_id uuid,
  output_name text check (char_length(output_name) <= 255),
  output_size_bytes bigint check (output_size_bytes >= 0),
  options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object'),
  provider text not null default 'browser' check (provider in ('browser', 'server')),
  error_message text check (char_length(error_message) <= 2000),
  duration_ms integer check (duration_ms >= 0),
  created_at timestamptz not null default now(),
  foreign key (output_document_id, user_id) references public.documents (id, user_id) on delete set null (output_document_id)
);
create index conversion_history_user_idx on public.document_conversion_history (user_id, created_at desc);
create index conversion_history_output_idx on public.document_conversion_history (output_document_id);

-- ── Rate limiting (server routes) ────────────────────────────────────────────
create table public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (bucket ~ '^[a-z0-9_:-]{1,64}$'),
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (user_id, bucket, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;

-- Returns true when the call is allowed. Fixed windows; old windows are cleaned up opportunistically.
create or replace function public.consume_rate_limit(p_bucket text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_window timestamptz;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit' using errcode = '22023';
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (user_id, bucket, window_start, request_count)
  values (v_uid, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start)
  do update set request_count = r.request_count + 1
  returning r.request_count into v_count;

  if random() < 0.02 then
    delete from public.rate_limits where user_id = v_uid and window_start < now() - interval '2 days';
  end if;

  return v_count <= p_limit;
end;
$$;
revoke execute on function public.consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;

-- ── Row level security, grants and updated_at triggers ───────────────────────
do $$
declare
  t text;
  owner_tables text[] := array[
    'tasks', 'task_completions', 'exams', 'study_sessions', 'study_goals', 'study_journal',
    'flashcard_decks', 'flashcards', 'flashcard_reviews', 'practice_tests', 'practice_attempts',
    'ai_conversations', 'ai_messages', 'push_subscriptions', 'bookmarks', 'document_conversion_history'
  ];
  touch_tables text[] := array[
    'tasks', 'exams', 'study_sessions', 'study_goals', 'study_journal', 'flashcard_decks', 'flashcards',
    'practice_tests', 'ai_conversations', 'push_subscriptions', 'bookmarks'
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

-- Notifications: users read, mark read and delete their own; rows are created by server functions.
alter table public.notifications enable row level security;
revoke all on table public.notifications from anon;
grant select, update, delete on table public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated using ((select auth.uid()) = user_id);
create policy notifications_update_own on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy notifications_delete_own on public.notifications for delete to authenticated using ((select auth.uid()) = user_id);

-- Achievements & challenges: read-only for users (written by security-definer functions).
alter table public.achievements enable row level security;
revoke all on table public.achievements from anon;
grant select on table public.achievements to authenticated;
create policy achievements_select_own on public.achievements for select to authenticated using ((select auth.uid()) = user_id);

alter table public.daily_challenges enable row level security;
revoke all on table public.daily_challenges from anon;
grant select on table public.daily_challenges to authenticated;
create policy daily_challenges_select_own on public.daily_challenges for select to authenticated using ((select auth.uid()) = user_id);
