-- Notes: saving with conflict protection, automatic version history and
-- handwritten page sync. All functions run as the caller (row-level security
-- applies). A save never loses data: if the note changed elsewhere since this
-- device last saw it, the other copy is kept in version history first.

-- Copies a note's current state (and its handwritten pages) into history.
create or replace function public.note_snapshot(p_note_id uuid, p_reason text default 'manual')
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_reason not in ('auto', 'manual', 'restore', 'conflict') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  insert into public.note_versions (note_id, version, title, content, content_text, pages, reason)
  select n.id, n.version, n.title, n.content, n.content_text,
         case when n.note_type = 'handwritten' then (
           select coalesce(jsonb_agg(jsonb_build_object(
                    'id', p.id, 'page_number', p.page_number, 'template', p.template,
                    'width', p.width, 'height', p.height, 'strokes', p.strokes, 'images', p.images)
                  order by p.page_number), '[]'::jsonb)
             from public.note_pages p where p.note_id = n.id)
         end,
         p_reason
    from public.notes n
   where n.id = p_note_id and n.user_id = (select auth.uid())
  returning id into v_id;
  if v_id is null then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

-- True when the note has no history entry from the last 10 minutes.
create or replace function public.note_needs_auto_snapshot(p_note_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select not exists (
    select 1 from public.note_versions v
     where v.note_id = p_note_id and v.created_at > now() - interval '10 minutes'
  );
$$;

create or replace function public.save_note(
  p_id uuid,
  p_base_version integer,
  p_title text,
  p_content jsonb,
  p_content_text text,
  p_word_count integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cur public.notes;
  v_conflict boolean;
  v_title text := left(coalesce(nullif(btrim(p_title), ''), 'Untitled note'), 300);
begin
  select * into cur from public.notes
   where id = p_id and user_id = (select auth.uid()) and deleted_at is null
   for update;
  if cur.id is null then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;

  v_conflict := cur.version <> p_base_version;
  if v_conflict then
    perform public.note_snapshot(cur.id, 'conflict');
  elsif (cur.content_text <> coalesce(p_content_text, '') or cur.title <> v_title)
        and cur.content_text <> ''
        and public.note_needs_auto_snapshot(cur.id) then
    perform public.note_snapshot(cur.id, 'auto');
  end if;

  update public.notes
     set title = v_title,
         content = p_content,
         content_text = left(coalesce(p_content_text, ''), 1000000),
         word_count = greatest(0, coalesce(p_word_count, 0)),
         version = cur.version + 1,
         last_edited_at = now()
   where id = cur.id
  returning * into cur;

  return jsonb_build_object('note', to_jsonb(cur) - 'search_vector', 'conflict', v_conflict);
end;
$$;

create or replace function public.save_note_page(
  p_id uuid,
  p_base_version integer,
  p_strokes jsonb,
  p_images jsonb,
  p_template text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cur public.note_pages;
  v_conflict boolean;
begin
  select * into cur from public.note_pages
   where id = p_id and user_id = (select auth.uid())
   for update;
  if cur.id is null then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;

  v_conflict := cur.version <> p_base_version;
  if v_conflict then
    perform public.note_snapshot(cur.note_id, 'conflict');
  elsif jsonb_array_length(cur.strokes) > 0 and public.note_needs_auto_snapshot(cur.note_id) then
    perform public.note_snapshot(cur.note_id, 'auto');
  end if;

  update public.note_pages
     set strokes = coalesce(p_strokes, '[]'::jsonb),
         images = coalesce(p_images, '[]'::jsonb),
         template = coalesce(p_template, template),
         version = cur.version + 1
   where id = cur.id
  returning * into cur;

  update public.notes set last_edited_at = now() where id = cur.note_id;

  return jsonb_build_object('page', to_jsonb(cur), 'conflict', v_conflict);
end;
$$;

-- Puts a past version back. The current state is kept in history first.
create or replace function public.restore_note_version(p_version_id uuid)
returns public.notes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v public.note_versions;
  cur public.notes;
  pg jsonb;
begin
  select * into v from public.note_versions where id = p_version_id and user_id = (select auth.uid());
  if v.id is null then
    raise exception 'version_not_found' using errcode = 'P0002';
  end if;
  perform public.note_snapshot(v.note_id, 'restore');

  update public.notes
     set title = v.title, content = v.content, content_text = v.content_text,
         version = version + 1, last_edited_at = now()
   where id = v.note_id and user_id = (select auth.uid())
  returning * into cur;

  if v.pages is not null then
    delete from public.note_pages where note_id = v.note_id;
    for pg in select value from jsonb_array_elements(v.pages) loop
      insert into public.note_pages (note_id, page_number, template, width, height, strokes, images)
      values (v.note_id, (pg ->> 'page_number')::integer, coalesce(pg ->> 'template', 'blank'),
              coalesce((pg ->> 'width')::integer, 1240), coalesce((pg ->> 'height')::integer, 1754),
              coalesce(pg -> 'strokes', '[]'::jsonb), coalesce(pg -> 'images', '[]'::jsonb));
    end loop;
  end if;
  return cur;
end;
$$;

-- Keeps notes.page_count in step with the handwritten pages.
create or replace function public.note_pages_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note uuid := coalesce(new.note_id, old.note_id);
begin
  update public.notes
     set page_count = (select count(*) from public.note_pages where note_id = v_note)
   where id = v_note;
  return null;
end;
$$;

create trigger note_pages_count
  after insert or delete on public.note_pages
  for each row execute function public.note_pages_count();

revoke execute on function public.note_pages_count() from public, anon, authenticated;
revoke all on function public.note_snapshot(uuid, text) from public, anon;
revoke all on function public.note_needs_auto_snapshot(uuid) from public, anon;
revoke all on function public.save_note(uuid, integer, text, jsonb, text, integer) from public, anon;
revoke all on function public.save_note_page(uuid, integer, jsonb, jsonb, text) from public, anon;
revoke all on function public.restore_note_version(uuid) from public, anon;
grant execute on function public.note_snapshot(uuid, text) to authenticated;
grant execute on function public.note_needs_auto_snapshot(uuid) to authenticated;
grant execute on function public.save_note(uuid, integer, text, jsonb, text, integer) to authenticated;
grant execute on function public.save_note_page(uuid, integer, jsonb, jsonb, text) to authenticated;
grant execute on function public.restore_note_version(uuid) to authenticated;
