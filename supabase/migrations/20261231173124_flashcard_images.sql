-- Flashcard images are stored in the private note-assets bucket, in the owner's
-- own folder: <user id>/flashcards/<deck id>/<file>. The paths must stay inside
-- that folder, so a card can't point at (or later queue the deletion of) a file
-- that belongs to someone else.
alter table public.flashcards
  add constraint flashcards_front_image_owner check (
    front_image_path is null
    or (front_image_path like user_id::text || '/flashcards/%' and position('..' in front_image_path) = 0)
  ),
  add constraint flashcards_back_image_owner check (
    back_image_path is null
    or (back_image_path like user_id::text || '/flashcards/%' and position('..' in back_image_path) = 0)
  );

-- When a card is deleted (directly or with its deck) or an image is replaced or
-- removed, the old file is queued for removal through the Storage API.
create or replace function public.enqueue_flashcard_images_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.storage_deletion_queue (user_id, bucket_id, path)
    select old.user_id, 'note-assets', p
      from unnest(array[old.front_image_path, old.back_image_path]) as p
     where p is not null;
    return old;
  end if;

  insert into public.storage_deletion_queue (user_id, bucket_id, path)
  select old.user_id, 'note-assets', p
    from unnest(array[old.front_image_path, old.back_image_path]) as p
   where p is not null
     and p is distinct from new.front_image_path
     and p is distinct from new.back_image_path;
  return new;
end;
$$;

create trigger flashcards_enqueue_images_delete
  after delete or update of front_image_path, back_image_path on public.flashcards
  for each row execute function public.enqueue_flashcard_images_delete();

revoke execute on function public.enqueue_flashcard_images_delete() from public, anon, authenticated;
