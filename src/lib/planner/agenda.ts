import { addDaysToKey } from "@/lib/utilities/dates";

import { nextOccurrence, occurrencesBetween, reminderInstant } from "./recurrence";

/** The fields of a task the planner logic needs (a subset of the database row). */
export type PlannerTask = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  due_time: string | null;
  recurrence_rule: string | null;
  completed_at: string | null;
  priority: number;
  reminder_at: string | null;
  reminder_sent_at: string | null;
  reminder_offset_minutes: number | null;
};
export type PlannerCompletion = { task_id: string; occurrence_date: string };

export type AgendaItem<T extends PlannerTask = PlannerTask> = {
  key: string;
  task: T;
  /** The calendar date this item falls on (the occurrence for repeating tasks). */
  date: string;
  done: boolean;
  recurring: boolean;
  overdue: boolean;
};

function completionSet(completions: PlannerCompletion[]) {
  return new Set(completions.map((c) => `${c.task_id}:${c.occurrence_date}`));
}

const byTime = <T extends PlannerTask>(a: AgendaItem<T>, b: AgendaItem<T>) =>
  a.date.localeCompare(b.date) ||
  Number(a.done) - Number(b.done) ||
  (a.task.due_time ?? "99").localeCompare(b.task.due_time ?? "99") ||
  b.task.priority - a.task.priority ||
  a.task.title.localeCompare(b.task.title);

/** Every dated task and repeating occurrence between two dates (inclusive), sorted. */
export function agendaBetween<T extends PlannerTask>(tasks: T[], completions: PlannerCompletion[], from: string, to: string, today: string): AgendaItem<T>[] {
  const doneSet = completionSet(completions);
  const items: AgendaItem<T>[] = [];
  for (const task of tasks) {
    if (!task.due_date) continue;
    if (task.recurrence_rule) {
      for (const date of occurrencesBetween(task.recurrence_rule, task.due_date, from, to)) {
        const done = doneSet.has(`${task.id}:${date}`);
        items.push({ key: `${task.id}:${date}`, task, date, done, recurring: true, overdue: !done && date < today });
      }
    } else if (task.due_date >= from && task.due_date <= to) {
      const done = task.status === "done";
      items.push({ key: task.id, task, date: task.due_date, done, recurring: false, overdue: !done && task.due_date < today });
    }
  }
  return items.sort(byTime);
}

/** Unfinished items before today: one-off tasks of any age, repeating occurrences from the last week. */
export function overdueItems<T extends PlannerTask>(tasks: T[], completions: PlannerCompletion[], today: string): AgendaItem<T>[] {
  const doneSet = completionSet(completions);
  const yesterday = addDaysToKey(today, -1);
  const items: AgendaItem<T>[] = [];
  for (const task of tasks) {
    if (!task.due_date || task.due_date > yesterday) continue;
    if (task.recurrence_rule) {
      for (const date of occurrencesBetween(task.recurrence_rule, task.due_date, addDaysToKey(today, -7), yesterday)) {
        if (!doneSet.has(`${task.id}:${date}`)) items.push({ key: `${task.id}:${date}`, task, date, done: false, recurring: true, overdue: true });
      }
    } else if (task.status !== "done") {
      items.push({ key: task.id, task, date: task.due_date, done: false, recurring: false, overdue: true });
    }
  }
  return items.sort(byTime);
}

/**
 * When a repeating task's reminder has fired (or was missed), the next one:
 * the first unfinished occurrence whose reminder time is still ahead. Null
 * when nothing needs changing.
 */
export function nextReminder(task: PlannerTask, completions: PlannerCompletion[], now: Date, zone: string, today: string): string | null {
  if (!task.recurrence_rule || !task.due_date || task.reminder_offset_minutes == null) return null;
  const current = task.reminder_at ? new Date(task.reminder_at) : null;
  if (current && current > now && !task.reminder_sent_at) return null;
  const doneSet = completionSet(completions);
  let from = addDaysToKey(today, -1) > task.due_date ? addDaysToKey(today, -1) : task.due_date;
  for (let i = 0; i < 60; i += 1) {
    const date = nextOccurrence(task.recurrence_rule, task.due_date, from);
    if (!date) return null;
    const at = reminderInstant(date, task.due_time, task.reminder_offset_minutes, zone);
    if (at > now && !doneSet.has(`${task.id}:${date}`)) {
      return current && Math.abs(current.getTime() - at.getTime()) < 1000 && !task.reminder_sent_at ? null : at.toISOString();
    }
    from = addDaysToKey(date, 1);
  }
  return null;
}
