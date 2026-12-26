-- Focus timer state changes. Every timestamp comes from the database clock
-- (now()), so a session started on one device and finished on another is
-- timed consistently even when the devices' clocks disagree.
-- All functions run as the caller: row-level security still applies.

create or replace function public.focus_start(
  p_mode text,
  p_kind text default 'focus',
  p_planned_seconds integer default null,
  p_subject_id uuid default null,
  p_task_id uuid default null,
  p_cycle_number smallint default null,
  p_device_id text default null
) returns public.study_sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.study_sessions;
begin
  insert into public.study_sessions
    (mode, kind, status, planned_seconds, subject_id, task_id, cycle_number, device_id, started_at, running_since)
  values
    (p_mode, p_kind, 'running', p_planned_seconds, p_subject_id, p_task_id, p_cycle_number, left(p_device_id, 64), now(), now())
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.focus_pause(p_id uuid) returns public.study_sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.study_sessions;
begin
  update public.study_sessions
     set accumulated_seconds = least(172800, accumulated_seconds
           + greatest(0, round(extract(epoch from (now() - running_since))))::integer),
         running_since = null,
         status = 'paused',
         pause_count = pause_count + 1
   where id = p_id and user_id = (select auth.uid()) and status = 'running'
  returning * into v_row;
  if v_row.id is null then
    raise exception 'session_not_running' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create or replace function public.focus_resume(p_id uuid) returns public.study_sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.study_sessions;
begin
  update public.study_sessions
     set status = 'running', running_since = now()
   where id = p_id and user_id = (select auth.uid()) and status = 'paused'
  returning * into v_row;
  if v_row.id is null then
    raise exception 'session_not_paused' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

-- Ends a running or paused session. A timed session never records more than
-- was planned; if it ran out while the app was closed, ended_at is the moment
-- the timer actually reached zero, not the moment the app noticed.
create or replace function public.focus_finish(p_id uuid, p_status text default 'completed', p_note text default null)
returns public.study_sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.study_sessions;
  v_total numeric;
  v_duration integer;
begin
  if p_status not in ('completed', 'stopped') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select * into v_row from public.study_sessions
   where id = p_id and user_id = (select auth.uid()) and status in ('running', 'paused')
   for update;
  if v_row.id is null then
    raise exception 'session_not_active' using errcode = 'P0002';
  end if;

  v_total := v_row.accumulated_seconds
    + case when v_row.status = 'running' then greatest(0, extract(epoch from (now() - v_row.running_since))) else 0 end;
  v_total := least(v_total, 172800);
  v_duration := floor(least(v_total, coalesce(v_row.planned_seconds, v_total)))::integer;

  update public.study_sessions
     set status = p_status,
         running_since = null,
         accumulated_seconds = floor(v_total)::integer,
         duration_seconds = v_duration,
         ended_at = case
           when v_row.status = 'running' and v_row.planned_seconds is not null and v_total > v_row.planned_seconds
             then now() - make_interval(secs => (v_total - v_row.planned_seconds)::double precision)
           else now()
         end,
         note = coalesce(left(p_note, 2000), note)
   where id = p_id
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.focus_interrupt(p_id uuid, p_seconds integer) returns public.study_sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.study_sessions;
begin
  update public.study_sessions
     set interruption_count = interruption_count + 1,
         interruption_seconds = interruption_seconds + greatest(0, least(coalesce(p_seconds, 0), 86400))
   where id = p_id and user_id = (select auth.uid()) and status in ('running', 'paused')
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.focus_start(text, text, integer, uuid, uuid, smallint, text) from public, anon;
revoke all on function public.focus_pause(uuid) from public, anon;
revoke all on function public.focus_resume(uuid) from public, anon;
revoke all on function public.focus_finish(uuid, text, text) from public, anon;
revoke all on function public.focus_interrupt(uuid, integer) from public, anon;
grant execute on function public.focus_start(text, text, integer, uuid, uuid, smallint, text) to authenticated;
grant execute on function public.focus_pause(uuid) to authenticated;
grant execute on function public.focus_resume(uuid) to authenticated;
grant execute on function public.focus_finish(uuid, text, text) to authenticated;
grant execute on function public.focus_interrupt(uuid, integer) to authenticated;
