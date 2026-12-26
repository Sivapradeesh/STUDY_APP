"use client";

import { Bell, CalendarClock, EllipsisVertical, GraduationCap, Pencil, Repeat, Sparkles, Timer, Trash2 } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { features } from "@/config/features";
import { subjectColor } from "@/config/subject-appearance";
import type { AgendaItem } from "@/lib/planner/agenda";
import { describeRule } from "@/lib/planner/recurrence";
import { daysBetween, formatDayKey, relativeDayLabel } from "@/lib/utilities/dates";
import { cn } from "@/lib/utils";
import { EXAM_TYPES, PRIORITIES, TASK_TYPES, type Exam, type Task } from "@/services/planner";
import type { Subject } from "@/services/subjects";

export const PRIORITY_TONE: Record<number, string> = {
  1: "text-muted-foreground",
  2: "text-sky-700 dark:text-sky-300",
  3: "text-amber-700 dark:text-amber-300",
  4: "text-destructive",
};

export const typeLabel = (value: string) => TASK_TYPES.find((t) => t.value === value)?.label ?? "Task";
export const examTypeLabel = (value: string) => EXAM_TYPES.find((t) => t.value === value)?.label ?? "Exam";
export const priorityLabel = (value: number) => PRIORITIES.find((p) => p.value === value)?.label ?? "Medium";
export const shortTime = (time: string | null) => (time ? time.slice(0, 5) : null);

export function SubjectChip({ subject }: { subject: Subject | undefined }) {
  if (!subject) return null;
  const tone = subjectColor(subject.color);
  return (
    <span className={cn("inline-flex max-w-40 items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-medium", tone.soft, tone.text)}>
      <span className={cn("size-1.5 shrink-0 rounded-full", tone.swatch)} />
      <span className="truncate">{subject.name}</span>
    </span>
  );
}

export type TaskActions = {
  toggle: (item: AgendaItem<Task> | { task: Task; date: string | null; done: boolean }) => void;
  edit: (task: Task) => void;
  remove: (task: Task) => void;
};

export function TaskItem({
  item,
  subject,
  actions,
  today,
  showDate = false,
  compact = false,
}: {
  item: { key?: string; task: Task; date: string | null; done: boolean; overdue?: boolean; recurring?: boolean };
  subject: Subject | undefined;
  actions: TaskActions;
  today: string;
  showDate?: boolean;
  compact?: boolean;
}) {
  const { task } = item;
  const time = shortTime(task.due_time);
  const repeat = task.recurrence_rule ? describeRule(task.recurrence_rule, task.due_date) : null;
  return (
    <div className={cn("group flex items-start gap-3 rounded-xl border bg-card px-3 py-2.5", item.done && "opacity-60")}>
      <Checkbox
        className="mt-0.5"
        checked={item.done}
        onCheckedChange={() => actions.toggle({ task, date: item.date, done: item.done })}
        aria-label={item.done ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
      />
      <button type="button" onClick={() => actions.edit(task)} className="min-w-0 flex-1 text-left">
        <span className={cn("block text-sm font-medium break-words", item.done && "line-through")}>{task.title}</span>
        {!compact && (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {showDate && item.date && (
              <span className={cn(item.overdue && "font-medium text-destructive")}>{relativeDayLabel(item.date, today)}</span>
            )}
            {time && <span>{time}</span>}
            <SubjectChip subject={subject} />
            {task.task_type !== "task" && <span>{typeLabel(task.task_type)}</span>}
            {task.priority >= 3 && <span className={PRIORITY_TONE[task.priority]}>{priorityLabel(task.priority)}</span>}
            {task.status === "in_progress" && !item.done && <span>In progress</span>}
            {task.estimated_minutes && <span>{task.estimated_minutes} min</span>}
            {repeat && (
              <span className="inline-flex items-center gap-1" title={repeat}>
                <Repeat className="size-3" />
                <span className="sr-only">{repeat}</span>
              </span>
            )}
            {task.reminder_at && !item.done && <Bell className="size-3" aria-label="Reminder set" />}
            {task.source === "ai_plan" && <Sparkles className="size-3" aria-label="From an AI study plan" />}
          </span>
        )}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="-my-1 size-8 shrink-0" aria-label={`Options for ${task.title}`}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => actions.edit(task)}>
            <Pencil /> Edit
          </DropdownMenuItem>
          {features.focus && !item.done && (
            <DropdownMenuItem asChild>
              <Link href={`/focus?task=${task.id}`}>
                <Timer /> Focus on this
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(task)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function countdownLabel(date: string, today: string) {
  const days = daysBetween(today, date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return `${formatDayKey(date)} (past)`;
  return `In ${days} days`;
}

export function ExamItem({
  exam,
  subject,
  today,
  onEdit,
  onDelete,
  compact = false,
}: {
  exam: Exam;
  subject: Subject | undefined;
  today: string;
  onEdit: (exam: Exam) => void;
  onDelete?: (exam: Exam) => void;
  compact?: boolean;
}) {
  const days = daysBetween(today, exam.exam_date);
  return (
    <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5">
      <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" />
      <button type="button" onClick={() => onEdit(exam)} className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-medium break-words">{exam.title}</span>
        {!compact && (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className={cn("font-medium", days >= 0 && days <= 3 ? "text-destructive" : "text-primary")}>{countdownLabel(exam.exam_date, today)}</span>
            <span>{formatDayKey(exam.exam_date, { weekday: "short", day: "numeric", month: "short" })}</span>
            {exam.start_time && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3" />
                {shortTime(exam.start_time)}
              </span>
            )}
            <SubjectChip subject={subject} />
            <span>{examTypeLabel(exam.exam_type)}</span>
            {exam.location && <span>{exam.location}</span>}
          </span>
        )}
      </button>
      {onDelete && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="-my-1 size-8 shrink-0" aria-label={`Options for ${exam.title}`}>
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(exam)}>
              <Pencil /> Edit
            </DropdownMenuItem>
            {features.ai && exam.subject_id && (
              <DropdownMenuItem asChild>
                <Link href={`/ai?tool=study_plan&subjectId=${exam.subject_id}`}>
                  <Sparkles /> Make a study plan
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(exam)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {!compact && days >= 0 && <Badge variant="outline" className="hidden shrink-0 sm:inline-flex">{days === 0 ? "Today" : `${days}d`}</Badge>}
    </div>
  );
}
