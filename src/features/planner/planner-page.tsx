"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, GraduationCap, ListTodo, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { features } from "@/config/features";
import { useSubjects } from "@/features/subjects/hooks";
import { usePreferences, useTimeZone } from "@/hooks/use-profile";
import { agendaBetween, overdueItems, type AgendaItem } from "@/lib/planner/agenda";
import { reminderInstant } from "@/lib/planner/recurrence";
import { addDaysToKey, formatDayKey, relativeDayLabel, todayKey } from "@/lib/utilities/dates";
import { pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { PRIORITIES, TASK_TYPES, type Exam, type Task, type TaskType } from "@/services/planner";
import type { Subject } from "@/services/subjects";

import { DayView, monthGrid, MonthView, startOfWeek, WeekView } from "./calendar-views";
import { ExamDialog } from "./exam-dialog";
import { useCompletions, useDeleteExam, useDeleteTask, useExams, useTasks, useToggleTask, useUpdateTask } from "./hooks";
import { TaskDialog, type TaskDefaults } from "./task-dialog";
import { ExamItem, TaskItem, type TaskActions } from "./task-item";

const VIEWS = ["list", "day", "week", "month", "assignments", "exams"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { list: "List", day: "Day", week: "Week", month: "Month", assignments: "Assignments", exams: "Exams" };
const ALL = "__all__";
const TRACKED_TYPES = new Set(["assignment", "project", "lab"]);
const VALID_DATE = /^\d{4}-\d{2}-\d{2}$/;

function Section({ title, count, tone, children }: { title: string; count: number; tone?: "danger"; children: React.ReactNode }) {
  if (!count) return null;
  return (
    <section className="space-y-2">
      <h2 className={cn("text-sm font-semibold", tone === "danger" && "text-destructive")}>
        {title} <span className="font-normal text-muted-foreground">· {count}</span>
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function PlannerPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const zone = useTimeZone();
  const { data: prefs } = usePreferences();
  const weekStart = prefs?.week_starts_on ?? 1;
  const today = todayKey(zone);

  const tasks = useTasks();
  const completions = useCompletions();
  const exams = useExams();
  const { data: subjectList = [] } = useSubjects();
  const subjects = useMemo(() => new Map<string, Subject>(subjectList.map((s) => [s.id, s])), [subjectList]);

  const toggle = useToggleTask();
  const update = useUpdateTask();
  const removeTask = useDeleteTask();
  const removeExam = useDeleteExam();

  const viewParam = params.get("view");
  const view: View = VIEWS.includes(viewParam as View) ? (viewParam as View) : params.get("exam") ? "exams" : "list";
  const dateParam = params.get("date");
  const date = dateParam && VALID_DATE.test(dateParam) ? dateParam : today;

  const [subjectFilter, setSubjectFilter] = useState(ALL);
  const [typeFilter, setTypeFilter] = useState(ALL);
  const [priorityFilter, setPriorityFilter] = useState(ALL);
  const [showCompleted, setShowCompleted] = useState(false);

  const [taskDialog, setTaskDialog] = useState<{ task: Task | null; defaults?: TaskDefaults } | null>(null);
  const [examDialog, setExamDialog] = useState<{ exam: Exam | null; date?: string } | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [deletingExam, setDeletingExam] = useState<Exam | null>(null);

  // Links from search and notifications: /planner?task=… or ?exam=…
  const linkedTask = params.get("task") ? (tasks.data?.find((t) => t.id === params.get("task")) ?? null) : null;
  const linkedExam = params.get("exam") ? (exams.data?.find((e) => e.id === params.get("exam")) ?? null) : null;

  function setParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const filteredTasks = useMemo(
    () =>
      (tasks.data ?? []).filter(
        (t) =>
          (subjectFilter === ALL || (subjectFilter === "none" ? !t.subject_id : t.subject_id === subjectFilter)) &&
          (typeFilter === ALL || t.task_type === typeFilter) &&
          (priorityFilter === ALL || t.priority === Number(priorityFilter)),
      ),
    [tasks.data, subjectFilter, typeFilter, priorityFilter],
  );
  const filteredExams = useMemo(
    () => (exams.data ?? []).filter((e) => subjectFilter === ALL || (subjectFilter === "none" ? !e.subject_id : e.subject_id === subjectFilter)),
    [exams.data, subjectFilter],
  );

  const actions: TaskActions = {
    toggle: ({ task, date: day, done }) => {
      if (task.recurrence_rule && !day) return;
      toggle.mutate({ task, done: !done, date: task.recurrence_rule ? day : null });
    },
    edit: (task) => setTaskDialog({ task }),
    remove: (task) => setDeletingTask(task),
  };

  function moveTask(task: Task, to: string) {
    // The reminder moves with the task (the database re-arms it when reminder_at changes).
    const reminder_at = task.reminder_offset_minutes != null ? reminderInstant(to, task.due_time, task.reminder_offset_minutes, zone).toISOString() : task.reminder_at;
    update.mutate(
      { id: task.id, patch: { due_date: to, reminder_at } },
      { onSuccess: () => toast.success(`Moved to ${formatDayKey(to, { weekday: "short", day: "numeric", month: "short" })}`) },
    );
  }

  // ── Range for the calendar views ──
  const range = useMemo(() => {
    if (view === "day") return { from: date, to: date };
    if (view === "week") {
      const from = startOfWeek(date, weekStart);
      return { from, to: addDaysToKey(from, 6) };
    }
    if (view === "month") {
      const grid = monthGrid(date, weekStart);
      return { from: grid[0], to: grid[41] };
    }
    return { from: today, to: addDaysToKey(today, 13) };
  }, [view, date, weekStart, today]);

  const calendarItems = useMemo(
    () => agendaBetween(filteredTasks, completions.data ?? [], range.from, range.to, today),
    [filteredTasks, completions.data, range, today],
  );

  // ── List view ──
  const list = useMemo(() => {
    const done = completions.data ?? [];
    const oneOff = filteredTasks.filter((t) => !t.recurrence_rule);
    const repeating = filteredTasks.filter((t) => t.recurrence_rule);
    const upcoming = [
      ...agendaBetween(oneOff, done, today, "9999-12-31", today),
      ...agendaBetween(repeating, done, today, addDaysToKey(today, 13), today),
    ].sort((a, b) => a.date.localeCompare(b.date) || (a.task.due_time ?? "99").localeCompare(b.task.due_time ?? "99") || b.task.priority - a.task.priority);
    const weekEnd = addDaysToKey(today, 7);
    return {
      overdue: overdueItems(filteredTasks, done, today),
      today: upcoming.filter((i) => i.date === today),
      week: upcoming.filter((i) => i.date > today && i.date <= weekEnd && !i.done),
      later: upcoming.filter((i) => i.date > weekEnd && !i.done),
      undated: filteredTasks.filter((t) => !t.due_date && t.status !== "done"),
      completed: oneOff
        .filter((t) => t.status === "done")
        .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))
        .slice(0, 50),
    };
  }, [filteredTasks, completions.data, today]);

  const loading = tasks.isPending || completions.isPending || exams.isPending;
  const error = tasks.isError || completions.isError || exams.isError;
  const subjectFor = (id: string | null) => (id ? subjects.get(id) : undefined);
  const renderItem = (item: AgendaItem<Task>, showDate = true) => (
    <TaskItem key={item.key} item={item} subject={subjectFor(item.task.subject_id)} actions={actions} today={today} showDate={showDate} />
  );

  const step = (dir: number) => {
    const next =
      view === "day" ? addDaysToKey(date, dir) : view === "week" ? addDaysToKey(date, dir * 7) : shiftMonth(date, dir);
    setParams({ date: next === today ? null : next });
  };
  const periodLabel =
    view === "day"
      ? `${relativeDayLabel(date, today) === formatDayKey(date) ? "" : `${relativeDayLabel(date, today)} · `}${formatDayKey(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`
      : view === "week"
        ? `${formatDayKey(range.from, { day: "numeric", month: "short" })} – ${formatDayKey(range.to, { day: "numeric", month: "short", year: "numeric" })}`
        : formatDayKey(`${date.slice(0, 7)}-15`, { month: "long", year: "numeric" });

  const trackerTasks = filteredTasks.filter((t) => TRACKED_TYPES.has(t.task_type));
  const upcomingExams = filteredExams.filter((e) => e.exam_date >= today);
  const pastExams = filteredExams.filter((e) => e.exam_date < today).reverse();
  const nothingYet = !loading && !tasks.data?.length && !exams.data?.length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <PageHeader
        title="Planner"
        description="Assignments, deadlines, study tasks and exams in one place."
        actions={
          <>
            <Button variant="outline" onClick={() => setExamDialog({ exam: null, date: view === "list" ? undefined : date })}>
              <GraduationCap /> <span className="hidden sm:inline">Add exam</span>
            </Button>
            <Button onClick={() => setTaskDialog({ task: null, defaults: { due_date: view === "list" || view === "exams" ? today : date } })}>
              <Plus /> Add task
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Tabs value={view} onValueChange={(v) => setParams({ view: v === "list" ? null : v })}>
          <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden">
            {VIEWS.map((v) => (
              <TabsTrigger key={v} value={v}>
                {VIEW_LABEL[v]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap gap-2">
          <Select value={subjectFilter} onValueChange={setSubjectFilter}>
            <SelectTrigger className="w-40" aria-label="Filter by subject">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All subjects</SelectItem>
              <SelectItem value="none">No subject</SelectItem>
              {subjectList
                .filter((s) => !s.is_archived)
                .map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {view !== "exams" && (
            <>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-36" aria-label="Filter by type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All types</SelectItem>
                  {TASK_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="w-36" aria-label="Filter by priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any priority</SelectItem>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.value} value={String(p.value)}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      </div>

      {(view === "day" || view === "week" || view === "month") && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => step(-1)} aria-label="Previous">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" onClick={() => step(1)} aria-label="Next">
            <ChevronRight />
          </Button>
          <Button variant="ghost" onClick={() => setParams({ date: null })} disabled={date === today}>
            Today
          </Button>
          <h2 className="ml-1 text-base font-semibold">{periodLabel}</h2>
        </div>
      )}

      {error ? (
        <ErrorState
          error={tasks.error ?? completions.error ?? exams.error}
          retry={() => {
            void tasks.refetch();
            void completions.refetch();
            void exams.refetch();
          }}
        />
      ) : loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : nothingYet && view === "list" ? (
        <div className="rounded-2xl border border-dashed p-8 text-center">
          <ListTodo className="mx-auto mb-3 size-8 text-muted-foreground" />
          <h2 className="font-semibold">Plan your first week</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Add assignments, study sessions and exams. Each can belong to a subject, repeat, and remind you before it&apos;s due.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button onClick={() => setTaskDialog({ task: null, defaults: { due_date: today } })}>
              <Plus /> Add a task
            </Button>
            <Button variant="outline" onClick={() => setExamDialog({ exam: null })}>
              <GraduationCap /> Add an exam
            </Button>
            {features.ai && (
              <Button variant="outline" asChild>
                <Link href="/ai?tool=study_plan">
                  <Sparkles /> Make a study plan with AI
                </Link>
              </Button>
            )}
          </div>
        </div>
      ) : view === "list" ? (
        <div className="space-y-6">
          {upcomingExams.length > 0 && (
            <Section title="Coming up" count={Math.min(upcomingExams.length, 3)}>
              {upcomingExams.slice(0, 3).map((exam) => (
                <ExamItem key={exam.id} exam={exam} subject={subjectFor(exam.subject_id)} today={today} onEdit={(e) => setExamDialog({ exam: e })} onDelete={setDeletingExam} />
              ))}
            </Section>
          )}
          <Section title="Overdue" tone="danger" count={list.overdue.length}>
            {list.overdue.map((i) => renderItem(i))}
          </Section>
          <Section title="Today" count={list.today.length}>
            {list.today.map((i) => renderItem(i, false))}
          </Section>
          {!list.today.length && !list.overdue.length && (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Nothing due today.</p>
          )}
          <Section title="Next 7 days" count={list.week.length}>
            {list.week.map((i) => renderItem(i))}
          </Section>
          <Section title="Later" count={list.later.length}>
            {list.later.map((i) => renderItem(i))}
          </Section>
          <Section title="No date" count={list.undated.length}>
            {list.undated.map((task) => renderItem({ key: task.id, task, date: "", done: false, recurring: false, overdue: false }, false))}
          </Section>
          {list.completed.length > 0 && (
            <div>
              <Button variant="ghost" size="sm" onClick={() => setShowCompleted((s) => !s)}>
                {showCompleted ? "Hide" : "Show"} completed ({list.completed.length})
              </Button>
              {showCompleted && (
                <div className="mt-2 space-y-2">
                  {list.completed.map((task) => renderItem({ key: task.id, task, date: task.due_date ?? "", done: true, recurring: false, overdue: false }))}
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Repeating tasks show their next two weeks here; the calendar shows every date.</p>
        </div>
      ) : view === "day" || view === "week" || view === "month" ? (
        (() => {
          const shared = {
            items: calendarItems,
            exams: filteredExams.filter((e) => e.exam_date >= range.from && e.exam_date <= range.to),
            subjects,
            actions,
            today,
            onEditExam: (exam: Exam) => setExamDialog({ exam }),
            onAdd: (day: string) => setTaskDialog({ task: null, defaults: { due_date: day } }),
            onMove: moveTask,
          };
          const pickDay = (day: string) => setParams({ view: "day", date: day === today ? null : day });
          if (view === "day") return <DayView date={date} {...shared} />;
          if (view === "week") return <WeekView weekStartDate={range.from} onPickDay={pickDay} {...shared} />;
          return <MonthView month={date} weekStart={weekStart} onPickDay={pickDay} {...shared} />;
        })()
      ) : view === "assignments" ? (
        <AssignmentBoard
          tasks={trackerTasks}
          subjects={subjects}
          today={today}
          actions={actions}
          onStatus={(task, status) =>
            update.mutate({ id: task.id, patch: { status, completed_at: status === "done" ? new Date().toISOString() : null } })
          }
          onAdd={(type) => setTaskDialog({ task: null, defaults: { task_type: type, due_date: addDaysToKey(today, 7) } })}
        />
      ) : (
        <div className="space-y-6">
          {!filteredExams.length && (
            <div className="rounded-2xl border border-dashed p-8 text-center">
              <GraduationCap className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Add your exams to see a countdown and get reminders before each one.</p>
              <Button className="mt-4" onClick={() => setExamDialog({ exam: null })}>
                <CalendarPlus /> Add an exam
              </Button>
            </div>
          )}
          <Section title="Upcoming exams" count={upcomingExams.length}>
            {upcomingExams.map((exam) => (
              <ExamItem key={exam.id} exam={exam} subject={subjectFor(exam.subject_id)} today={today} onEdit={(e) => setExamDialog({ exam: e })} onDelete={setDeletingExam} />
            ))}
          </Section>
          <Section title="Past exams" count={pastExams.length}>
            {pastExams.map((exam) => (
              <ExamItem key={exam.id} exam={exam} subject={subjectFor(exam.subject_id)} today={today} onEdit={(e) => setExamDialog({ exam: e })} onDelete={setDeletingExam} />
            ))}
          </Section>
        </div>
      )}

      <TaskDialog
        open={!!taskDialog || !!linkedTask}
        onOpenChange={(open) => {
          if (open) return;
          setTaskDialog(null);
          if (params.get("task")) setParams({ task: null });
        }}
        task={taskDialog ? taskDialog.task : linkedTask}
        defaults={taskDialog?.defaults}
      />
      <ExamDialog
        open={!!examDialog || !!linkedExam}
        onOpenChange={(open) => {
          if (open) return;
          setExamDialog(null);
          if (params.get("exam")) setParams({ exam: null });
        }}
        exam={examDialog ? examDialog.exam : linkedExam}
        defaultDate={examDialog?.date}
      />
      <ConfirmDialog
        open={!!deletingTask}
        onOpenChange={(open) => !open && setDeletingTask(null)}
        title={`Delete “${deletingTask?.title ?? ""}”?`}
        description={deletingTask?.recurrence_rule ? "This deletes every occurrence of this repeating task. It can't be undone." : "This can't be undone."}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (deletingTask) await removeTask.mutateAsync(deletingTask.id);
        }}
      />
      <ConfirmDialog
        open={!!deletingExam}
        onOpenChange={(open) => !open && setDeletingExam(null)}
        title={`Delete “${deletingExam?.title ?? ""}”?`}
        description="The exam and its reminders are removed. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (deletingExam) await removeExam.mutateAsync(deletingExam.id);
        }}
      />
    </div>
  );
}

function shiftMonth(key: string, dir: number) {
  const [y, m] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + dir, 1));
  return date.toISOString().slice(0, 10);
}

const COLUMNS = [
  { status: "todo", label: "To do" },
  { status: "in_progress", label: "In progress" },
  { status: "done", label: "Done" },
] as const;

function AssignmentBoard({
  tasks,
  subjects,
  today,
  actions,
  onStatus,
  onAdd,
}: {
  tasks: Task[];
  subjects: Map<string, Subject>;
  today: string;
  actions: TaskActions;
  onStatus: (task: Task, status: "todo" | "in_progress" | "done") => void;
  onAdd: (type: TaskType) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Assignments, projects and labs by progress.</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onAdd("assignment")}>
            <Plus /> Assignment
          </Button>
          <Button variant="outline" size="sm" onClick={() => onAdd("project")}>
            <Plus /> Project
          </Button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const items = tasks
            .filter((t) => t.status === col.status)
            .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.priority - a.priority);
          return (
            <section key={col.status} className="space-y-2 rounded-2xl bg-muted/40 p-3">
              <h2 className="text-sm font-semibold">
                {col.label} <span className="font-normal text-muted-foreground">· {items.length}</span>
              </h2>
              {items.map((task) => (
                <div key={task.id} className="space-y-1.5">
                  <TaskItem
                    item={{ task, date: task.due_date, done: task.status === "done", overdue: task.status !== "done" && !!task.due_date && task.due_date < today }}
                    subject={task.subject_id ? subjects.get(task.subject_id) : undefined}
                    actions={{
                      ...actions,
                      // On the board the tick moves a whole assignment (even a repeating one) to Done.
                      toggle: () => onStatus(task, task.status === "done" ? "todo" : "done"),
                    }}
                    today={today}
                    showDate
                  />
                  <Select value={task.status} onValueChange={(v) => onStatus(task, v as "todo" | "in_progress" | "done")}>
                    <SelectTrigger size="sm" className="h-7 w-full text-xs" aria-label={`Status of ${task.title}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COLUMNS.map((c) => (
                        <SelectItem key={c.status} value={c.status}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
              {!items.length && <p className="py-4 text-center text-xs text-muted-foreground">{pluralize(0, "item")}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
