-- =============================================================================
-- Pulsera · 0006 · Workspace summaries and ordering helpers
-- All functions run as the caller, so row-level security limits them to the
-- signed-in user's own rows.
-- =============================================================================

-- Per-subject counts and recent focus time for the subjects page and dashboard.
create or replace function public.subject_summaries(p_days integer default 7)
returns table (
  subject_id uuid,
  folder_count integer,
  note_count integer,
  document_count integer,
  deck_count integer,
  focus_seconds bigint,
  last_activity_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with s as (
    select id from public.subjects where deleted_at is null
  ),
  f as (
    select subject_id, count(*)::integer as n, max(updated_at) as at
      from public.folders where deleted_at is null group by subject_id
  ),
  n as (
    select subject_id, count(*)::integer as n, max(last_edited_at) as at
      from public.notes where deleted_at is null and subject_id is not null group by subject_id
  ),
  d as (
    select subject_id, count(*)::integer as n, max(greatest(created_at, coalesce(last_opened_at, created_at))) as at
      from public.documents where deleted_at is null and subject_id is not null group by subject_id
  ),
  k as (
    select subject_id, count(*)::integer as n
      from public.flashcard_decks where deleted_at is null and subject_id is not null group by subject_id
  ),
  t as (
    select subject_id, sum(duration_seconds)::bigint as secs, max(ended_at) as at
      from public.study_sessions
     where kind = 'focus' and status in ('completed', 'stopped') and subject_id is not null
       and started_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 366))
     group by subject_id
  )
  select s.id,
         coalesce(f.n, 0), coalesce(n.n, 0), coalesce(d.n, 0), coalesce(k.n, 0), coalesce(t.secs, 0),
         nullif(greatest(coalesce(f.at, '-infinity'), coalesce(n.at, '-infinity'), coalesce(d.at, '-infinity'),
                         coalesce(t.at, '-infinity')), '-infinity'::timestamptz)
    from s
    left join f on f.subject_id = s.id
    left join n on n.subject_id = s.id
    left join d on d.subject_id = s.id
    left join k on k.subject_id = s.id
    left join t on t.subject_id = s.id;
$$;

-- Saves a manual order (and optionally a new group) for subjects.
create or replace function public.reorder_subjects(p_group_id uuid, p_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  update public.subjects s
     set position = o.ord::integer - 1, group_id = p_group_id
    from unnest(p_ids) with ordinality as o(id, ord)
   where s.id = o.id and s.user_id = auth.uid() and s.deleted_at is null;
end;
$$;

create or replace function public.reorder_subject_groups(p_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  update public.subject_groups g
     set position = o.ord::integer - 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where g.id = o.id and g.user_id = auth.uid();
end;
$$;

-- Saves the manual order of sibling folders.
create or replace function public.reorder_folders(p_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  update public.folders f
     set position = o.ord::integer - 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where f.id = o.id and f.user_id = auth.uid() and f.deleted_at is null;
end;
$$;

revoke execute on function public.subject_summaries(integer) from public, anon;
revoke execute on function public.reorder_subjects(uuid, uuid[]) from public, anon;
revoke execute on function public.reorder_subject_groups(uuid[]) from public, anon;
revoke execute on function public.reorder_folders(uuid[]) from public, anon;
grant execute on function public.subject_summaries(integer) to authenticated;
grant execute on function public.reorder_subjects(uuid, uuid[]) to authenticated;
grant execute on function public.reorder_subject_groups(uuid[]) to authenticated;
grant execute on function public.reorder_folders(uuid[]) to authenticated;
