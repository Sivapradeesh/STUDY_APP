-- Achievements and daily challenges, earned only from the user's own recorded
-- data, plus journal entries and practice tests in global search.
--
-- achievements and daily_challenges are read-only for users (select policies
-- only), so badges can't be granted by hand: these functions compute progress
-- from real rows and write only for auth.uid().

create or replace function public.refresh_achievements()
returns table (code text, progress bigint, target bigint, unlocked_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_tz text;
  v_threshold integer;
  v_focus_minutes bigint;
  v_sessions bigint;
  v_pomodoros bigint;
  v_early bigint;
  v_late bigint;
  v_longest bigint;
  v_notes bigint;
  v_documents bigint;
  v_decks bigint;
  v_reviews bigint;
  v_attempts bigint;
  v_perfect bigint;
  v_tasks bigint;
  v_journal bigint;
  v_challenges bigint;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select p.time_zone into v_tz from public.profiles p where p.id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');
  select up.streak_threshold_minutes * 60 into v_threshold from public.user_preferences up where up.user_id = v_uid;
  v_threshold := coalesce(v_threshold, 600);

  select coalesce(sum(s.duration_seconds), 0) / 60,
         count(*),
         count(*) filter (where s.mode = 'pomodoro' and s.status = 'completed'),
         count(*) filter (where s.duration_seconds >= 900 and extract(hour from s.started_at at time zone v_tz) < 7),
         count(*) filter (where s.duration_seconds >= 900 and extract(hour from s.started_at at time zone v_tz) >= 22)
    into v_focus_minutes, v_sessions, v_pomodoros, v_early, v_late
    from public.study_sessions s
   where s.user_id = v_uid and s.kind = 'focus' and s.status in ('completed', 'stopped');

  with per_day as (
    select (s.started_at at time zone v_tz)::date as d
      from public.study_sessions s
     where s.user_id = v_uid and s.kind = 'focus' and s.status in ('completed', 'stopped')
     group by 1
    having sum(s.duration_seconds) >= v_threshold
  ),
  islands as (select pd.d - (row_number() over (order by pd.d))::integer as grp from per_day pd)
  select coalesce(max(r.len), 0) into v_longest from (select count(*) as len from islands i group by i.grp) r;

  select count(*) into v_notes from public.notes n where n.user_id = v_uid and n.deleted_at is null;
  select count(*) into v_documents from public.documents d where d.user_id = v_uid and d.deleted_at is null;
  select count(*) into v_decks from public.flashcard_decks k where k.user_id = v_uid and k.deleted_at is null;
  select count(*) into v_reviews from public.flashcard_reviews r where r.user_id = v_uid;
  select count(*), count(*) filter (where a.score = a.max_score)
    into v_attempts, v_perfect
    from public.practice_attempts a where a.user_id = v_uid and a.completed_at is not null;
  select (select count(*) from public.tasks t where t.user_id = v_uid and t.status = 'done')
       + (select count(*) from public.task_completions tc where tc.user_id = v_uid)
    into v_tasks;
  select count(*) into v_journal from public.study_journal j where j.user_id = v_uid and char_length(btrim(j.content)) > 0;
  select count(*) into v_challenges from public.daily_challenges dc where dc.user_id = v_uid and dc.completed_at is not null;

  return query
  with catalogue(code, progress, target) as (
    values
      ('first_focus', v_sessions, 1::bigint),
      ('focus_10h', v_focus_minutes, 600::bigint),
      ('focus_50h', v_focus_minutes, 3000::bigint),
      ('focus_100h', v_focus_minutes, 6000::bigint),
      ('pomodoro_25', v_pomodoros, 25::bigint),
      ('streak_3', v_longest, 3::bigint),
      ('streak_7', v_longest, 7::bigint),
      ('streak_30', v_longest, 30::bigint),
      ('early_bird', v_early, 1::bigint),
      ('night_owl', v_late, 1::bigint),
      ('first_note', v_notes, 1::bigint),
      ('notes_25', v_notes, 25::bigint),
      ('first_document', v_documents, 1::bigint),
      ('library_50', v_documents, 50::bigint),
      ('first_deck', v_decks, 1::bigint),
      ('reviews_100', v_reviews, 100::bigint),
      ('reviews_1000', v_reviews, 1000::bigint),
      ('first_test', v_attempts, 1::bigint),
      ('perfect_test', v_perfect, 1::bigint),
      ('tasks_10', v_tasks, 10::bigint),
      ('tasks_50', v_tasks, 50::bigint),
      ('journal_7', v_journal, 7::bigint),
      ('challenges_10', v_challenges, 10::bigint)
  ),
  earned as (
    insert into public.achievements as a (user_id, code, unlocked_at, metadata)
    select v_uid, c.code, now(), jsonb_build_object('progress', c.progress, 'target', c.target)
      from catalogue c
     where c.progress >= c.target
    on conflict (user_id, code) do nothing
    returning a.code, a.unlocked_at
  )
  select c.code, c.progress, c.target, coalesce(e.unlocked_at, a.unlocked_at)
    from catalogue c
    left join earned e on e.code = c.code
    left join public.achievements a on a.user_id = v_uid and a.code = c.code;
end;
$$;

create or replace function public.refresh_daily_challenges()
returns table (code text, target integer, progress integer, completed_at timestamptz, challenge_date date)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_tz text;
  v_today date;
  v_from timestamptz;
  v_to timestamptz;
  v_goal integer;
  v_pool text[] := array['focus_sessions', 'write_journal', 'add_note'];
  v_n integer;
  v_doy integer;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select p.time_zone into v_tz from public.profiles p where p.id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');
  v_today := (now() at time zone v_tz)::date;
  v_from := v_today::timestamp at time zone v_tz;
  v_to := (v_today + 1)::timestamp at time zone v_tz;

  -- Today's three challenges: a focus target from the daily goal, plus two that
  -- rotate by day among those that make sense for this user.
  if not exists (select 1 from public.daily_challenges dc where dc.user_id = v_uid and dc.challenge_date = v_today) then
    select g.target_minutes into v_goal
      from public.study_goals g
     where g.user_id = v_uid and g.period = 'daily' and g.is_active and g.subject_id is null
     order by g.updated_at desc limit 1;
    v_goal := coalesce(v_goal, 60);

    if exists (select 1 from public.flashcards c join public.flashcard_decks k on k.id = c.deck_id and k.deleted_at is null
                where c.user_id = v_uid and not c.is_suspended) then
      v_pool := v_pool || 'review_cards';
    end if;
    if exists (select 1 from public.tasks t where t.user_id = v_uid and t.status <> 'done') then
      v_pool := v_pool || 'complete_tasks';
    end if;
    v_n := array_length(v_pool, 1);
    v_doy := extract(doy from v_today)::integer;

    insert into public.daily_challenges (user_id, challenge_date, code, target)
    values (v_uid, v_today, 'focus_minutes', greatest(15, least(180, (round(v_goal * 0.5 / 5.0) * 5)::integer)))
    on conflict do nothing;

    foreach v_code in array array[v_pool[1 + (v_doy % v_n)], v_pool[1 + ((v_doy + 1) % v_n)]] loop
      insert into public.daily_challenges (user_id, challenge_date, code, target)
      values (v_uid, v_today, v_code, case v_code when 'focus_sessions' then 2 when 'review_cards' then 20 when 'complete_tasks' then 2 else 1 end)
      on conflict do nothing;
    end loop;
  end if;

  return query
  with prog as (
    select dc.id, dc.code, dc.target, dc.completed_at, dc.challenge_date,
           (case dc.code
              when 'focus_minutes' then (
                select coalesce(sum(s.duration_seconds), 0) / 60 from public.study_sessions s
                 where s.user_id = v_uid and s.kind = 'focus' and s.status in ('completed', 'stopped')
                   and s.started_at >= v_from and s.started_at < v_to)
              when 'focus_sessions' then (
                select count(*) from public.study_sessions s
                 where s.user_id = v_uid and s.kind = 'focus' and s.status = 'completed'
                   and s.started_at >= v_from and s.started_at < v_to)
              when 'review_cards' then (
                select count(*) from public.flashcard_reviews r
                 where r.user_id = v_uid and r.reviewed_at >= v_from and r.reviewed_at < v_to)
              when 'complete_tasks' then (
                (select count(*) from public.tasks t where t.user_id = v_uid and t.completed_at >= v_from and t.completed_at < v_to)
                + (select count(*) from public.task_completions tc where tc.user_id = v_uid and tc.completed_at >= v_from and tc.completed_at < v_to))
              when 'write_journal' then (
                select count(*) from public.study_journal j
                 where j.user_id = v_uid and j.entry_date = v_today and char_length(btrim(j.content)) > 0)
              when 'add_note' then (
                select count(*) from public.notes n
                 where n.user_id = v_uid and n.deleted_at is null and n.created_at >= v_from and n.created_at < v_to)
              else 0
            end)::integer as progress
      from public.daily_challenges dc
     where dc.user_id = v_uid and dc.challenge_date = v_today
  ),
  done as (
    update public.daily_challenges dc
       set completed_at = now()
      from prog p
     where dc.id = p.id and p.completed_at is null and p.progress >= p.target
    returning dc.id, dc.completed_at
  )
  select p.code, p.target, p.progress, coalesce(d.completed_at, p.completed_at), p.challenge_date
    from prog p
    left join done d on d.id = p.id
   order by case p.code when 'focus_minutes' then 0 else 1 end, p.code;
end;
$$;

revoke all on function public.refresh_achievements() from public, anon;
revoke all on function public.refresh_daily_challenges() from public, anon;
grant execute on function public.refresh_achievements() to authenticated;
grant execute on function public.refresh_daily_challenges() to authenticated;

-- Global search: add journal entries and practice tests (row-level security
-- still limits results to the caller's own rows).
create or replace function public.search_workspace(p_query text, p_limit integer default 30)
returns table (kind text, id uuid, title text, subtitle text, subject_id uuid, folder_id uuid, parent_id uuid, updated_at timestamptz, rank real)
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
    select 'document', d.id, d.name,
           case when d.kind = 'audio' then 'Recording' else upper(d.file_extension) || ' file' end,
           d.subject_id, d.folder_id, null::uuid, d.updated_at,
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
    select 'practice_test', pt.id, pt.title, 'Practice test', pt.subject_id, null::uuid, null::uuid, pt.updated_at,
           (0.35 + extensions.similarity(pt.title, v_q))::real
      from public.practice_tests pt
     where pt.title ilike v_like
    union all
    select 'journal', j.id, to_char(j.entry_date, 'DD Mon YYYY'), 'Journal entry', null::uuid, null::uuid, null::uuid,
           j.updated_at, 0.3::real
      from public.study_journal j
     where j.content ilike v_like or coalesce(j.highlights, '') ilike v_like
        or coalesce(j.distractions, '') ilike v_like or coalesce(j.tomorrow_plan, '') ilike v_like
    union all
    select 'bookmark', b.id, b.title, initcap(replace(b.kind, '_', ' ')) || ' bookmark', b.subject_id, null::uuid,
           b.document_id, b.updated_at, 0.3::real
      from public.bookmarks b
     where b.title ilike v_like or coalesce(b.note, '') ilike v_like or coalesce(b.url, '') ilike v_like
  )
  select h.kind, h.id, h.title, h.subtitle, h.subject_id, h.folder_id, h.parent_id, h.updated_at, h.rank
    from hits h
   order by h.rank desc, h.updated_at desc
   limit v_limit;
end;
$$;
