-- Pulsera · 0011 · Planner: reminder offsets (so repeating tasks can re-arm) and task source.
alter table public.tasks
  add column if not exists reminder_offset_minutes integer
    check (reminder_offset_minutes between 0 and 43200),
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'ai_plan'));

comment on column public.tasks.reminder_offset_minutes is
  'Minutes before the due time that the reminder fires. Lets the app re-arm reminders of repeating tasks for the next occurrence.';
