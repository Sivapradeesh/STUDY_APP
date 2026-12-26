"use client";

import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { GraduationCap, Plus, Repeat } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { subjectColor } from "@/config/subject-appearance";
import type { AgendaItem } from "@/lib/planner/agenda";
import { addDaysToKey, formatDayKey, weekdayShort } from "@/lib/utilities/dates";
import { cn } from "@/lib/utils";
import type { Exam, Task } from "@/services/planner";
import type { Subject } from "@/services/subjects";

import { ExamItem, shortTime, TaskItem, type TaskActions } from "./task-item";

/** The first day of the week containing `key`; weekStart follows JS getDay (0 Sunday, 1 Monday, 6 Saturday). */
export function startOfWeek(key: string, weekStart: number) {
  const [y, m, d] = key.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDaysToKey(key, -((day - weekStart + 7) % 7));
}

export function monthGrid(key: string, weekStart: number) {
  const first = `${key.slice(0, 7)}-01`;
  const start = startOfWeek(first, weekStart);
  return Array.from({ length: 42 }, (_, i) => addDaysToKey(start, i));
}

type ViewProps = {
  items: AgendaItem<Task>[];
  exams: Exam[];
  subjects: Map<string, Subject>;
  actions: TaskActions;
  today: string;
  onEditExam: (exam: Exam) => void;
  onAdd: (date: string) => void;
  onMove: (task: Task, date: string) => void;
};

function useCalendarDnd(items: AgendaItem<Task>[], onMove: ViewProps["onMove"]) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  function onDragEnd(event: DragEndEvent) {
    const date = event.over?.id ? String(event.over.id) : null;
    const item = items.find((i) => i.key === event.active.id);
    if (date && item && !item.recurring && item.date !== date) onMove(item.task, date);
  }
  return { sensors, onDragEnd };
}

function DayDrop({ date, className, children }: { date: string; className?: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: date });
  return (
    <div ref={setNodeRef} className={cn(className, isOver && "bg-primary/10 ring-2 ring-primary/40")}>
      {children}
    </div>
  );
}

/** A compact calendar chip; one-off tasks can be dragged to another day. */
function Chip({ item, subject, onOpen, onToggle }: { item: AgendaItem<Task>; subject: Subject | undefined; onOpen: () => void; onToggle: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.key, disabled: item.recurring || item.done });
  const tone = subjectColor(subject?.color);
  return (
    <div
      ref={setNodeRef}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={cn(
        "group flex items-center gap-1.5 rounded-md border-l-2 bg-muted/60 px-1.5 py-1 text-xs",
        subject ? tone.border : "border-muted-foreground/40",
        item.done && "opacity-50",
        item.overdue && "bg-destructive/10",
        isDragging && "z-10 shadow-lg",
        !item.recurring && !item.done && "cursor-grab touch-none",
      )}
      {...attributes}
      {...listeners}
    >
      <input
        type="checkbox"
        checked={item.done}
        onChange={onToggle}
        onPointerDown={(e) => e.stopPropagation()}
        className="size-3.5 shrink-0 accent-primary"
        aria-label={item.done ? `Mark “${item.task.title}” as not done` : `Mark “${item.task.title}” as done`}
      />
      <button
        type="button"
        onClick={onOpen}
        className={cn("min-w-0 flex-1 truncate text-left", item.done && "line-through")}
        title={item.task.title}
      >
        {shortTime(item.task.due_time) && <span className="mr-1 text-muted-foreground">{shortTime(item.task.due_time)}</span>}
        {item.task.title}
      </button>
      {item.recurring && <Repeat className="size-3 shrink-0 text-muted-foreground" aria-label="Repeats" />}
    </div>
  );
}

function ExamChip({ exam, onOpen }: { exam: Exam; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-1.5 rounded-md bg-primary/15 px-1.5 py-1 text-left text-xs font-medium text-primary" title={exam.title}>
      <GraduationCap className="size-3.5 shrink-0" />
      <span className="truncate">{exam.title}</span>
    </button>
  );
}

export function MonthView({ month, weekStart, onPickDay, ...props }: ViewProps & { month: string; weekStart: number; onPickDay: (date: string) => void }) {
  const days = monthGrid(month, weekStart);
  const dnd = useCalendarDnd(props.items, props.onMove);
  const byDay = groupByDay(props.items);
  const examsByDay = groupExams(props.exams);
  return (
    <DndContext {...dnd}>
      <div className="overflow-hidden rounded-xl border">
        <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground">
          {days.slice(0, 7).map((d) => (
            <div key={d} className="py-2">
              {weekdayShort(d)}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((date) => {
            const items = byDay.get(date) ?? [];
            const exams = examsByDay.get(date) ?? [];
            const inMonth = date.slice(0, 7) === month.slice(0, 7);
            const shown = 3;
            const all = exams.length + items.length;
            return (
              <DayDrop key={date} date={date} className={cn("group/day min-h-24 border-r border-b p-1 sm:min-h-28 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-muted/30")}>
                <div className="mb-1 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onPickDay(date)}
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs",
                      date === props.today ? "bg-primary font-semibold text-primary-foreground" : inMonth ? "hover:bg-accent" : "text-muted-foreground hover:bg-accent",
                    )}
                    aria-label={`Open ${formatDayKey(date, { weekday: "long", day: "numeric", month: "long" })}`}
                  >
                    {Number(date.slice(8))}
                  </button>
                  <Button variant="ghost" size="icon" className="size-6 opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100" onClick={() => props.onAdd(date)} aria-label={`Add a task on ${formatDayKey(date)}`}>
                    <Plus className="size-3.5" />
                  </Button>
                </div>
                <div className="hidden space-y-1 sm:block">
                  {exams.slice(0, shown).map((e) => (
                    <ExamChip key={e.id} exam={e} onOpen={() => props.onEditExam(e)} />
                  ))}
                  {items.slice(0, Math.max(0, shown - exams.length)).map((item) => (
                    <Chip
                      key={item.key}
                      item={item}
                      subject={item.task.subject_id ? props.subjects.get(item.task.subject_id) : undefined}
                      onOpen={() => props.actions.edit(item.task)}
                      onToggle={() => props.actions.toggle(item)}
                    />
                  ))}
                  {all > shown && (
                    <button type="button" onClick={() => onPickDay(date)} className="px-1.5 text-xs text-muted-foreground hover:underline">
                      +{all - shown} more
                    </button>
                  )}
                </div>
                {all > 0 && (
                  <button type="button" onClick={() => onPickDay(date)} className="flex flex-wrap gap-0.5 sm:hidden" aria-label={`${all} items`}>
                    {exams.map((e) => (
                      <span key={e.id} className="size-1.5 rounded-full bg-primary" />
                    ))}
                    {items.slice(0, 6).map((i) => (
                      <span key={i.key} className={cn("size-1.5 rounded-full", i.done ? "bg-muted-foreground/40" : i.overdue ? "bg-destructive" : "bg-foreground/60")} />
                    ))}
                  </button>
                )}
              </DayDrop>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Drag a task to another day to reschedule it. Repeating tasks are moved from their edit form.</p>
    </DndContext>
  );
}

export function WeekView({ weekStartDate, onPickDay, ...props }: ViewProps & { weekStartDate: string; onPickDay: (date: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDaysToKey(weekStartDate, i));
  const dnd = useCalendarDnd(props.items, props.onMove);
  const byDay = groupByDay(props.items);
  const examsByDay = groupExams(props.exams);
  return (
    <DndContext {...dnd}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {days.map((date) => (
          <DayDrop key={date} date={date} className={cn("flex min-h-24 flex-col rounded-xl border p-2 2xl:min-h-32", date === props.today && "border-primary/50 bg-primary/5")}>
            <div className="mb-2 flex items-center justify-between">
              <button type="button" onClick={() => onPickDay(date)} className="text-left hover:underline">
                <span className="text-xs text-muted-foreground">{weekdayShort(date)} </span>
                <span className={cn("text-sm font-semibold", date === props.today && "text-primary")}>{Number(date.slice(8))}</span>
              </button>
              <Button variant="ghost" size="icon" className="size-6" onClick={() => props.onAdd(date)} aria-label={`Add a task on ${formatDayKey(date)}`}>
                <Plus className="size-3.5" />
              </Button>
            </div>
            <div className="space-y-1">
              {(examsByDay.get(date) ?? []).map((e) => (
                <ExamChip key={e.id} exam={e} onOpen={() => props.onEditExam(e)} />
              ))}
              {(byDay.get(date) ?? []).map((item) => (
                <Chip
                  key={item.key}
                  item={item}
                  subject={item.task.subject_id ? props.subjects.get(item.task.subject_id) : undefined}
                  onOpen={() => props.actions.edit(item.task)}
                  onToggle={() => props.actions.toggle(item)}
                />
              ))}
            </div>
          </DayDrop>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Drag a task to another day to reschedule it.</p>
    </DndContext>
  );
}

export function DayView({ date, ...props }: ViewProps & { date: string }) {
  const items = props.items.filter((i) => i.date === date);
  const exams = props.exams.filter((e) => e.exam_date === date);
  const minutes = items.filter((i) => !i.done).reduce((sum, i) => sum + (i.task.estimated_minutes ?? 0), 0);
  return (
    <div className="space-y-2">
      {exams.map((exam) => (
        <ExamItem key={exam.id} exam={exam} subject={exam.subject_id ? props.subjects.get(exam.subject_id) : undefined} today={props.today} onEdit={props.onEditExam} />
      ))}
      {items.map((item) => (
        <TaskItem key={item.key} item={item} subject={item.task.subject_id ? props.subjects.get(item.task.subject_id) : undefined} actions={props.actions} today={props.today} />
      ))}
      {!items.length && !exams.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing planned for this day.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button variant="outline" size="sm" onClick={() => props.onAdd(date)}>
          <Plus /> Add a task on this day
        </Button>
        {minutes > 0 && <span className="text-xs text-muted-foreground">About {minutes} minutes of planned work left</span>}
      </div>
    </div>
  );
}

function groupByDay(items: AgendaItem<Task>[]) {
  const map = new Map<string, AgendaItem<Task>[]>();
  for (const item of items) map.set(item.date, [...(map.get(item.date) ?? []), item]);
  return map;
}

function groupExams(exams: Exam[]) {
  const map = new Map<string, Exam[]>();
  for (const exam of exams) map.set(exam.exam_date, [...(map.get(exam.exam_date) ?? []), exam]);
  return map;
}
