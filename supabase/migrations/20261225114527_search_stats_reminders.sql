-- =============================================================================
-- Pulsera · 0005 · Global search, study statistics, reminders, realtime sync
-- Read-only functions run as the caller (RLS applies). The reminder job runs as
-- the database owner from pg_cron and is not callable through the API.
-- =============================================================================

alter table public.user_preferences add column if not exists last_revision_reminder_on date;

-- Changing a reminder re-arms it.
create or replace function public.rearm_task_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reminder_at is distinct from old.reminder_at then
    new.reminder_sent_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_rearm_reminder
  before update of reminder_at on public.tasks
  for each row execute function public.rearm_task_reminder();

create or replace function public.rearm_exam_reminders()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.exam_date is distinct from old.exam_date then
    new.reminders_sent := '{}';
  elsif new.reminder_days is distinct from old.reminder_days then
    new.reminders_sent := array(select x from unnest(old.reminders_sent) as x where x = any (new.reminder_days));
  end if;
  return new;
end;
$$;

create trigger exams_rearm_reminders
  before update of exam_date, reminder_days on public.exams
  for each row execute function public.rearm_exam_reminders();

-- ── Global search ────────────────────────────────────────────────────────────
-- Prefix full-text search over notes, documents and flashcards plus name search
-- over everything else. Private folders, their subfolders and their contents are
-- left out.
create or replace function public.search_workspace(p_query text, p_limit integer default 30)
returns table (
  kind text,
  id uuid,
  title text,
  subtitle text,
  subject_id uuid,
  folder_id uuid,
  parent_id uuid,
  updated_at timestamptz,
  rank real
)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q text := left(btrim(coalesce(p_query, '')), 200);
  v_like text;
  v_tsq tsquery;
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
begin
  if char_length(v_q) < 2 then
    return;
  end if;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & '))
    into v_tsq
    from regexp_split_to_table(lower(v_q), '[^[:alnum:]]+') as w
   where w <> '';

  return query
  with recursive private_folders as (
    select pf.id as folder_id from public.folders pf where pf.is_private and pf.deleted_at is null
    union
    select c.id from public.folders c join private_folders p on c.parent_id = p.folder_id
  ),
  hits as (
    select 'subject'::text as kind, s.id as id, s.name as title,
           case when s.is_archived then 'Archived subject' else 'Subject' end as subtitle,
           s.id as subject_id, null::uuid as folder_id, null::uuid as parent_id, s.updated_at as updated_at,
           (extensions.similarity(s.name, v_q) + case when s.name ilike v_like then 0.5 else 0 end)::real as rank
      from public.subjects s
     where s.deleted_at is null and (s.name ilike v_like or coalesce(s.code, '') ilike v_like)
    union all
    select 'folder', f.id, f.name, 'Folder', f.subject_id, f.id, f.parent_id, f.updated_at,
           (extensions.similarity(f.name, v_q) + 0.4)::real
      from public.folders f
     where f.deleted_at is null and f.name ilike v_like
       and f.id not in (select p.folder_id from private_folders p)
    union all
    select 'note', n.id, n.title,
           case when n.note_type = 'handwritten' then 'Handwritten note' else 'Note' end,
           n.subject_id, n.folder_id, null::uuid, n.updated_at,
           (coalesce(ts_rank(n.search_vector, v_tsq), 0) + case when n.title ilike v_like then 0.6 else 0 end)::real
      from public.notes n
     where n.deleted_at is null
       and (n.folder_id is null or n.folder_id not in (select p.folder_id from private_folders p))
       and (n.title ilike v_like or (v_tsq is not null and n.search_vector @@ v_tsq))
    union all
    select 'document', d.id, d.name, upper(d.file_extension) || ' file', d.subject_id, d.folder_id, null::uuid, d.updated_at,
           (coalesce(ts_rank(d.search_vector, v_tsq), 0) + case when d.name ilike v_like then 0.6 else 0 end)::real
      from public.documents d
     where d.deleted_at is null
       and (d.folder_id is null or d.folder_id not in (select p.folder_id from private_folders p))
       and (d.name ilike v_like or (v_tsq is not null and d.search_vector @@ v_tsq))
    union all
    select 'task', t.id, t.title, case when t.status = 'done' then 'Completed task' else 'Task' end,
           t.subject_id, null::uuid, null::uuid, t.updated_at, (0.3 + extensions.similarity(t.title, v_q))::real
      from public.tasks t
     where t.title ilike v_like
    union all
    select 'exam', e.id, e.title, 'Exam · ' || to_char(e.exam_date, 'DD Mon YYYY'), e.subject_id, null::uuid, null::uuid,
           e.updated_at, (0.35 + extensions.similarity(e.title, v_q))::real
      from public.exams e
     where e.title ilike v_like
    union all
    select 'deck', dk.id, dk.name, 'Flashcard deck', dk.subject_id, null::uuid, null::uuid, dk.updated_at,
           (0.4 + extensions.similarity(dk.name, v_q))::real
      from public.flashcard_decks dk
     where dk.deleted_at is null and dk.name ilike v_like
    union all
    select 'flashcard', c.id, left(c.front, 140), 'Flashcard', dk.subject_id, null::uuid, c.deck_id, c.updated_at,
           coalesce(ts_rank(c.search_vector, v_tsq), 0)::real
      from public.flashcards c
      join public.flashcard_decks dk on dk.id = c.deck_id and dk.deleted_at is null
     where v_tsq is not null and c.search_vector @@ v_tsq
    union all
    select 'bookmark', b.id, b.title, initcap(replace(b.kind, '_', ' ')) || ' bookmark', b.subject_id, null::uuid,
           b.document_id, b.updated_at, 0.3::real
      from public.bookmarks b
     where b.title ilike v_like or coalesce(b.note, '') ilike v_like
  )
  select h.kind, h.id, h.title, h.subtitle, h.subject_id, h.folder_id, h.parent_id, h.updated_at, h.rank
    from hits h
   order by h.rank desc, h.updated_at desc
   limit v_limit;
end;
$$;

-- ── Study statistics ─────────────────────────────────────────────────────────
-- Days are calendar days in the user's profile time zone. A day counts towards
-- the streak when its focus time reaches the user's streak threshold.
create or replace function public.study_stats(p_days integer default 7)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tz text;
  v_threshold integer;
  v_today date;
  v_days integer := least(greatest(coalesce(p_days, 7), 1), 366);
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select p.time_zone into v_tz from public.profiles p where p.id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');
  select up.streak_threshold_minutes * 60 into v_threshold from public.user_preferences up where up.user_id = v_uid;
  v_threshold := coalesce(v_threshold, 600);
  v_today := (now() at time zone v_tz)::date;

  with per_day as (
    select (s.started_at at time zone v_tz)::date as d,
           sum(s.duration_seconds)::bigint as secs,
           count(*)::integer as n
      from public.study_sessions s
     where s.user_id = v_uid and s.kind = 'focus' and s.status in ('completed', 'stopped')
     group by 1
  ),
  qualifying as (select pd.d from per_day pd where pd.secs >= v_threshold),
  islands as (select q.d, q.d - (row_number() over (order by q.d))::integer as grp from qualifying q),
  runs as (select min(i.d) as start_d, max(i.d) as end_d, count(*)::integer as len from islands i group by i.grp),
  window_days as (
    select v_today - (v_days - 1) + i as d from generate_series(0, v_days - 1) as i
  )
  select jsonb_build_object(
    'time_zone', v_tz,
    'today', v_today,
    'threshold_seconds', v_threshold,
    'streak_current', coalesce((select r.len from runs r where r.end_d >= v_today - 1 order by r.end_d desc limit 1), 0),
    'streak_longest', coalesce((select max(r.len) from runs r), 0),
    'today_met', exists (select 1 from qualifying q where q.d = v_today),
    'total_seconds', coalesce((select sum(pd.secs) from per_day pd), 0),
    'total_sessions', coalesce((select sum(pd.n) from per_day pd), 0),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', w.d, 'seconds', coalesce(pd.secs, 0), 'sessions', coalesce(pd.n, 0)) order by w.d)
        from window_days w left join per_day pd on pd.d = w.d), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.study_analytics(p_from date, p_to date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tz text;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'Choose a date range of up to 400 days' using errcode = '22023';
  end if;
  select p.time_zone into v_tz from public.profiles p where p.id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');

  with s as (
    select ss.subject_id, ss.task_id, ss.mode, ss.kind, ss.status, ss.duration_seconds, ss.pause_count,
           ss.interruption_count, ss.interruption_seconds, ss.planned_seconds,
           (ss.started_at at time zone v_tz) as local_ts
      from public.study_sessions ss
     where ss.user_id = v_uid
       and ss.status in ('completed', 'stopped')
       and ss.started_at >= (p_from::timestamp at time zone v_tz)
       and ss.started_at < ((p_to + 1)::timestamp at time zone v_tz)
  ),
  f as (select * from s where s.kind = 'focus'),
  days as (select p_from + i as d from generate_series(0, p_to - p_from) as i)
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'time_zone', v_tz,
    'totals', (select jsonb_build_object(
        'seconds', coalesce(sum(f.duration_seconds), 0),
        'sessions', count(*),
        'completed', count(*) filter (where f.status = 'completed'),
        'stopped', count(*) filter (where f.status = 'stopped'),
        'average_seconds', coalesce(round(avg(f.duration_seconds)), 0),
        'longest_seconds', coalesce(max(f.duration_seconds), 0),
        'interruptions', coalesce(sum(f.interruption_count), 0),
        'interruption_seconds', coalesce(sum(f.interruption_seconds), 0),
        'pauses', coalesce(sum(f.pause_count), 0),
        'active_days', count(distinct f.local_ts::date),
        'break_seconds', coalesce((select sum(b.duration_seconds) from s b where b.kind <> 'focus'), 0)
      ) from f),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', dd.d, 'seconds', coalesce(x.secs, 0), 'sessions', coalesce(x.n, 0)) order by dd.d)
        from days dd
        left join (select f.local_ts::date as d, sum(f.duration_seconds) as secs, count(*) as n from f group by 1) x on x.d = dd.d
    ), '[]'::jsonb),
    'by_subject', coalesce((
      select jsonb_agg(jsonb_build_object('subject_id', x.subject_id, 'seconds', x.secs, 'sessions', x.n) order by x.secs desc)
        from (select f.subject_id, sum(f.duration_seconds) as secs, count(*) as n from f group by f.subject_id) x
    ), '[]'::jsonb),
    'by_hour', coalesce((
      select jsonb_agg(jsonb_build_object('hour', x.h, 'seconds', x.secs, 'sessions', x.n) order by x.h)
        from (select extract(hour from f.local_ts)::integer as h, sum(f.duration_seconds) as secs, count(*) as n from f group by 1) x
    ), '[]'::jsonb),
    'by_weekday', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', x.dow, 'seconds', x.secs, 'sessions', x.n) order by x.dow)
        from (select extract(isodow from f.local_ts)::integer as dow, sum(f.duration_seconds) as secs, count(*) as n from f group by 1) x
    ), '[]'::jsonb),
    'by_mode', coalesce((
      select jsonb_agg(jsonb_build_object('mode', x.mode, 'seconds', x.secs, 'sessions', x.n) order by x.secs desc)
        from (select f.mode, sum(f.duration_seconds) as secs, count(*) as n from f group by f.mode) x
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- ── Reminders (scheduled) ────────────────────────────────────────────────────
-- Turns due task reminders, exam countdown days and daily revision reminders
-- into in-app notifications, honouring each user's notification preferences.
create or replace function public.generate_due_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_n integer;
begin
  -- Task reminders. Reminders more than a day old are marked handled silently.
  with due as (
    update public.tasks t
       set reminder_sent_at = now()
     where t.reminder_at is not null and t.reminder_sent_at is null and t.reminder_at <= now()
     returning t.id, t.user_id, t.title, t.due_date, t.due_time, t.status, t.reminder_at
  )
  insert into public.notifications (user_id, kind, title, body, url, data)
  select d.user_id, 'task_reminder', left(d.title, 200),
         case when d.due_date is null then 'Task reminder'
              else 'Due ' || to_char(d.due_date, 'Dy DD Mon') || coalesce(' at ' || left(d.due_time::text, 5), '') end,
         '/planner?task=' || d.id::text,
         jsonb_build_object('task_id', d.id)
    from due d
    join public.user_preferences p on p.user_id = d.user_id
   where p.notify_task_reminders and d.status <> 'done' and d.reminder_at > now() - interval '1 day';
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- Exam countdown reminders, sent from 08:00 local time on each chosen day.
  with candidates as (
    select e.id, e.user_id, e.title, e.exam_date,
           (e.exam_date - (now() at time zone pr.time_zone)::date) as days_left
      from public.exams e
      join public.profiles pr on pr.id = e.user_id
     where e.exam_date >= (now() at time zone pr.time_zone)::date
       and extract(hour from (now() at time zone pr.time_zone)) >= 8
  ),
  due as (
    select c.* from candidates c
      join public.exams e on e.id = c.id
     where c.days_left = any (e.reminder_days) and not (c.days_left = any (e.reminders_sent))
  ),
  marked as (
    update public.exams e set reminders_sent = array_append(e.reminders_sent, d.days_left)
      from due d where e.id = d.id
    returning e.id
  )
  insert into public.notifications (user_id, kind, title, body, url, data)
  select d.user_id, 'exam_reminder', left(d.title, 200),
         case d.days_left when 0 then 'Your exam is today. Good luck!'
                          when 1 then 'Your exam is tomorrow.'
                          else 'Your exam is in ' || d.days_left || ' days.' end,
         '/planner?exam=' || d.id::text,
         jsonb_build_object('exam_id', d.id, 'days_left', d.days_left)
    from due d
    join public.user_preferences p on p.user_id = d.user_id
   where p.notify_exam_reminders;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- Daily revision reminder when flashcards are due, at the user's chosen time.
  with eligible as (
    select p.user_id, (now() at time zone pr.time_zone)::date as local_day,
           (select count(*) from public.flashcards c
              join public.flashcard_decks dk on dk.id = c.deck_id and dk.deleted_at is null
             where c.user_id = p.user_id and not c.is_suspended and c.due_at <= now()) as due_count
      from public.user_preferences p
      join public.profiles pr on pr.id = p.user_id
     where p.notify_revision_reminders
       and (now() at time zone pr.time_zone)::time >= p.revision_reminder_time
       and (p.last_revision_reminder_on is null or p.last_revision_reminder_on < (now() at time zone pr.time_zone)::date)
  ),
  marked as (
    update public.user_preferences p set last_revision_reminder_on = e.local_day
      from eligible e where p.user_id = e.user_id
    returning p.user_id
  )
  insert into public.notifications (user_id, kind, title, body, url, data)
  select e.user_id, 'revision_reminder', 'Time to revise',
         e.due_count || case when e.due_count = 1 then ' flashcard is' else ' flashcards are' end || ' ready for review.',
         '/flashcards', jsonb_build_object('due_count', e.due_count)
    from eligible e
   where e.due_count > 0;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  return v_total;
end;
$$;

revoke execute on function public.generate_due_notifications() from public, anon, authenticated;
revoke execute on function public.rearm_task_reminder() from public, anon, authenticated;
revoke execute on function public.rearm_exam_reminders() from public, anon, authenticated;
revoke execute on function public.search_workspace(text, integer) from public, anon;
revoke execute on function public.study_stats(integer) from public, anon;
revoke execute on function public.study_analytics(date, date) from public, anon;
grant execute on function public.search_workspace(text, integer) to authenticated;
grant execute on function public.study_stats(integer) to authenticated;
grant execute on function public.study_analytics(date, date) to authenticated;

-- ── Scheduled jobs ───────────────────────────────────────────────────────────
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('pulsera-reminders', '*/5 * * * *', $$select public.generate_due_notifications()$$);

-- Empties recycle-bin batches past their retention period. The purge function is
-- created by the recycle-bin migration; until it exists the job does nothing.
select cron.schedule('pulsera-purge-expired-trash', '23 3 * * *', $job$
  do $body$
  begin
    if to_regprocedure('public.purge_expired_trash()') is not null then
      perform public.purge_expired_trash();
    end if;
  end
  $body$;
$job$);

-- ── Realtime (multi-device sync for small, frequently changing rows) ─────────
alter publication supabase_realtime add table
  public.study_sessions, public.tasks, public.exams, public.notifications, public.subjects, public.folders;
