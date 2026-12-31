-- Revision: flashcard reviews recorded atomically with the server clock,
-- deck summaries, and links from saved decks/tests back to the AI answer
-- they came from (so the same answer isn't saved twice).

alter table public.flashcard_decks add column source_message_id uuid;
alter table public.practice_tests add column source_message_id uuid;
create unique index flashcard_decks_source_message_uniq on public.flashcard_decks (user_id, source_message_id)
  where source_message_id is not null and deleted_at is null;
create unique index practice_tests_source_message_uniq on public.practice_tests (user_id, source_message_id)
  where source_message_id is not null;

-- Same rules as src/lib/domain/srs.ts. Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy.
create or replace function public.review_flashcard(p_card_id uuid, p_rating smallint, p_duration_ms integer default null)
returns public.flashcards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  c public.flashcards;
  v_state text;
  v_ease real;
  v_interval real;
  v_reps integer;
  v_lapses integer;
  v_due_minutes double precision;
  v_next real;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_rating is null or p_rating not between 1 and 4 then
    raise exception 'Rating must be 1 to 4' using errcode = '22023';
  end if;

  select * into c from public.flashcards f where f.id = p_card_id and f.user_id = v_uid for update;
  if not found then
    raise exception 'Card not found' using errcode = 'P0002';
  end if;

  v_state := c.state; v_ease := c.ease_factor; v_interval := c.interval_days;
  v_reps := c.repetitions; v_lapses := c.lapses;

  if c.state <> 'review' then
    if p_rating = 1 then
      v_state := case when c.state = 'relearning' then 'relearning' else 'learning' end; v_due_minutes := 1;
    elsif p_rating = 2 then
      v_state := case when c.state = 'relearning' then 'relearning' else 'learning' end; v_due_minutes := 6;
    elsif p_rating = 3 then
      v_interval := case when c.state = 'relearning' then greatest(1, c.interval_days) else 1 end;
      v_state := 'review'; v_reps := v_reps + 1; v_due_minutes := v_interval * 1440;
    else
      v_interval := case when c.state = 'relearning' then greatest(2, c.interval_days * 1.5) else 4 end;
      v_ease := v_ease + 0.15; v_state := 'review'; v_reps := v_reps + 1; v_due_minutes := v_interval * 1440;
    end if;
  else
    if p_rating = 1 then
      v_state := 'relearning'; v_ease := v_ease - 0.2; v_interval := greatest(1, c.interval_days * 0.5);
      v_lapses := v_lapses + 1; v_due_minutes := 10;
    else
      v_next := case p_rating
        when 2 then greatest(c.interval_days + 1, c.interval_days * 1.2)
        when 3 then greatest(c.interval_days + 1, c.interval_days * c.ease_factor)
        else greatest(c.interval_days + 1, c.interval_days * c.ease_factor * 1.3) end;
      v_ease := case p_rating when 2 then v_ease - 0.15 when 4 then v_ease + 0.15 else v_ease end;
      v_interval := least(36500, round(v_next::numeric, 2));
      v_state := 'review'; v_reps := v_reps + 1;
      v_due_minutes := v_interval * 1440;
    end if;
  end if;

  v_ease := least(5, greatest(1.3, round(v_ease::numeric, 2)));
  v_interval := least(36500, round(v_interval::numeric, 2));

  insert into public.flashcard_reviews (user_id, card_id, deck_id, rating, was_correct, duration_ms, interval_before, interval_after, ease_after)
  values (v_uid, c.id, c.deck_id, p_rating, p_rating >= 2,
          case when p_duration_ms between 0 and 3600000 then p_duration_ms end,
          c.interval_days, v_interval, v_ease);

  update public.flashcards f
     set state = v_state, ease_factor = v_ease, interval_days = v_interval, repetitions = v_reps, lapses = v_lapses,
         due_at = now() + make_interval(secs => v_due_minutes * 60),
         last_reviewed_at = now(),
         correct_count = f.correct_count + (case when p_rating >= 2 then 1 else 0 end),
         incorrect_count = f.incorrect_count + (case when p_rating = 1 then 1 else 0 end)
   where f.id = c.id
  returning * into c;
  return c;
end;
$$;

-- Card counts per deck for the deck list (the caller's decks only, through RLS).
create or replace function public.flashcard_deck_summaries()
returns table (deck_id uuid, total integer, new_count integer, due_count integer, learning_count integer, next_due_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.deck_id,
         count(*)::integer,
         count(*) filter (where c.state = 'new')::integer,
         count(*) filter (where c.state <> 'new' and c.due_at <= now())::integer,
         count(*) filter (where c.state in ('learning', 'relearning'))::integer,
         min(c.due_at) filter (where c.state <> 'new')
    from public.flashcards c
    join public.flashcard_decks d on d.id = c.deck_id and d.deleted_at is null
   where c.user_id = auth.uid() and not c.is_suspended
   group by c.deck_id;
$$;

revoke execute on function public.review_flashcard(uuid, smallint, integer) from public, anon;
revoke execute on function public.flashcard_deck_summaries() from public, anon;
grant execute on function public.review_flashcard(uuid, smallint, integer) to authenticated;
grant execute on function public.flashcard_deck_summaries() to authenticated;
