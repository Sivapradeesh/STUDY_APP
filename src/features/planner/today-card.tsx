"use client";

import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSubjects } from "@/features/subjects/hooks";
import { useTimeZone } from "@/hooks/use-profile";
import { agendaBetween, overdueItems } from "@/lib/planner/agenda";
import { todayKey } from "@/lib/utilities/dates";
import type { Task } from "@/services/planner";

import { useCompletions, useDeleteTask, useExams, useTasks, useToggleTask } from "./hooks";
import { TaskDialog } from "./task-dialog";
import { ExamItem, TaskItem, type TaskActions } from "./task-item";

/** Dashboard: what's due today, anything overdue and the next exams. */
export function PlannerTodayCard() {
  const zone = useTimeZone();
  const today = todayKey(zone);
  const tasks = useTasks();
  const completions = useCompletions();
  const exams = useExams();
  const { data: subjectList = [] } = useSubjects();
  const toggle = useToggleTask();
  const remove = useDeleteTask();
  const router = useRouter();
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
  const subjects = useMemo(() => new Map(subjectList.map((s) => [s.id, s])), [subjectList]);

  const items = useMemo(() => {
    const done = completions.data ?? [];
    const all = tasks.data ?? [];
    return [...overdueItems(all, done, today), ...agendaBetween(all, done, today, today, today)];
  }, [tasks.data, completions.data, today]);
  const nextExams = (exams.data ?? []).filter((e) => e.exam_date >= today).slice(0, 2);
  const left = items.filter((i) => !i.done).length;

  const actions: TaskActions = {
    toggle: ({ task, date, done }) => toggle.mutate({ task, done: !done, date: task.recurrence_rule ? date : null }),
    edit: (task) => setEditing(task),
    remove: (task) => setDeleting(task),
  };

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Today&apos;s plan</h2>
          <p className="text-sm text-muted-foreground">
            {tasks.isPending ? "Loading…" : left ? `${left} to do${items.some((i) => i.overdue) ? ", including overdue" : ""}` : "All clear for today"}
          </p>
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" onClick={() => setEditing(null)} aria-label="Add a task">
            <Plus />
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/planner">
              Planner <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
      {tasks.isPending || completions.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : (
        <div className="space-y-2">
          {nextExams.map((exam) => (
            <ExamItem key={exam.id} exam={exam} subject={exam.subject_id ? subjects.get(exam.subject_id) : undefined} today={today} onEdit={(e) => router.push(`/planner?exam=${e.id}`)} />
          ))}
          {items.slice(0, 6).map((item) => (
            <TaskItem key={item.key} item={item} subject={item.task.subject_id ? subjects.get(item.task.subject_id) : undefined} actions={actions} today={today} showDate={item.overdue} />
          ))}
          {items.length > 6 && (
            <Link href="/planner" className="block text-center text-xs text-muted-foreground hover:underline">
              {items.length - 6} more in the planner
            </Link>
          )}
          {!items.length && !nextExams.length && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Nothing due today.</p>}
        </div>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description={deleting?.recurrence_rule ? "This deletes every occurrence of this repeating task. It can't be undone." : "This can't be undone."}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
        }}
      />
      <TaskDialog open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)} task={editing} defaults={{ due_date: today }} />
    </section>
  );
}
