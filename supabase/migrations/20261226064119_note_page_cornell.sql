-- Handwritten pages can use a Cornell layout (cue column, notes, summary).
alter table public.note_pages drop constraint if exists note_pages_template_check;
alter table public.note_pages
  add constraint note_pages_template_check check (template in ('blank', 'ruled', 'grid', 'dotted', 'cornell'));
