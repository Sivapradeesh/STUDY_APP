-- Fix: append to the challenge pool with array_append (a bare string literal
-- was read as an array).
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
      v_pool := array_append(v_pool, 'review_cards');
    end if;
    if exists (select 1 from public.tasks t where t.user_id = v_uid and t.status <> 'done') then
      v_pool := array_append(v_pool, 'complete_tasks');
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
