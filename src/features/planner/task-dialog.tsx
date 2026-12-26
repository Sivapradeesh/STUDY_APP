"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUserId } from "@/features/auth/auth-provider";
import { useSubjects } from "@/features/subjects/hooks";
import { useTimeZone } from "@/hooks/use-profile";
import { buildRule, describeRule, nextOccurrence, parseRule, REMINDER_OPTIONS, reminderInstant, WEEKDAY_LABELS, weekdayOf, type RepeatFrequency } from "@/lib/planner/recurrence";
import { todayKey } from "@/lib/utilities/dates";
import { PRIORITIES, TASK_TYPES, type Task, type TaskType } from "@/services/planner";

import { useCreateTask, useUpdateTask } from "./hooks";

const NONE = "__none__";

/** More than a minute ago (called only when the form is submitted). */
const isPast = (instant: Date) => instant.getTime() < Date.now() - 60_000;

const schema = z
  .object({
    title: z.string().trim().min(1, "Give the task a title").max(300, "Use 300 characters or fewer"),
    task_type: z.string(),
    subject: z.string(),
    priority: z.string(),
    status: z.enum(["todo", "in_progress", "done"]),
    due_date: z.string(),
    due_time: z.string(),
    frequency: z.enum(["none", "daily", "weekdays", "weekly", "monthly", "yearly"]),
    interval: z.coerce.number<string | number>().int().min(1, "At least 1").max(99, "At most 99"),
    weekdays: z.array(z.number()),
    end: z.enum(["never", "until", "count"]),
    until: z.string(),
    count: z.coerce.number<string | number>().int().min(1).max(500),
    reminder: z.string(),
    estimate: z.string().regex(/^\d{0,4}$/, "Minutes as a whole number"),
    description: z.string().max(5000, "Use 5,000 characters or fewer"),
  })
  .refine((v) => !v.due_time || v.due_date, { path: ["due_time"], message: "Pick a date for this time" })
  .refine((v) => v.frequency === "none" || v.due_date, { path: ["due_date"], message: "A repeating task needs a start date" })
  .refine((v) => v.reminder === NONE || v.due_date, { path: ["reminder"], message: "Pick a due date to get a reminder" })
  .refine((v) => v.end !== "until" || v.frequency === "none" || (v.until && v.until >= v.due_date), { path: ["until"], message: "Pick an end date after the start" })
  .refine((v) => !v.estimate || (Number(v.estimate) >= 1 && Number(v.estimate) <= 1440), { path: ["estimate"], message: "Between 1 and 1,440 minutes" });

type Values = z.input<typeof schema>;

export type TaskDefaults = { due_date?: string; subject_id?: string | null; task_type?: TaskType };

export function TaskDialog({
  open,
  onOpenChange,
  task,
  defaults,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  defaults?: TaskDefaults;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
        {open && <TaskForm key={task?.id ?? "new"} task={task} defaults={defaults} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

const FREQUENCIES: { value: RepeatFrequency; label: string }[] = [
  { value: "none", label: "Doesn't repeat" },
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Every weekday (Mon–Fri)" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];
const UNIT: Record<string, string> = { daily: "days", weekly: "weeks", monthly: "months", yearly: "years" };

function TaskForm({ task, defaults, onDone }: { task?: Task | null; defaults?: TaskDefaults; onDone: () => void }) {
  const userId = useUserId();
  const zone = useTimeZone();
  const { data: subjects = [] } = useSubjects();
  const create = useCreateTask();
  const update = useUpdateTask();
  const repeat = parseRule(task?.recurrence_rule, task?.due_date ?? null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task?.title ?? "",
      task_type: task?.task_type ?? defaults?.task_type ?? "task",
      subject: task ? (task.subject_id ?? NONE) : (defaults?.subject_id ?? NONE),
      priority: String(task?.priority ?? 2),
      status: (task?.status as Values["status"]) ?? "todo",
      due_date: task?.due_date ?? defaults?.due_date ?? "",
      due_time: task?.due_time?.slice(0, 5) ?? "",
      frequency: repeat.frequency,
      interval: repeat.interval,
      weekdays: repeat.weekdays,
      end: repeat.end.type,
      until: repeat.end.type === "until" ? repeat.end.date : "",
      count: repeat.end.type === "count" ? repeat.end.count : 10,
      reminder: task?.reminder_offset_minutes != null ? String(task.reminder_offset_minutes) : NONE,
      estimate: task?.estimated_minutes ? String(task.estimated_minutes) : "",
      description: task?.description ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const [frequency, end, dueDate] = useWatch({ control: form.control, name: ["frequency", "end", "due_date"] });

  async function onSubmit(raw: Values) {
    const v = schema.parse(raw);
    const due_date = v.due_date || null;
    const rule = due_date
      ? buildRule(
          {
            frequency: v.frequency,
            interval: v.interval,
            weekdays: v.weekdays,
            end: v.end === "until" ? { type: "until", date: v.until } : v.end === "count" ? { type: "count", count: v.count } : { type: "never" },
          },
          due_date,
        )
      : null;
    const due_time = due_date && v.due_time ? v.due_time : null;
    const offset = v.reminder === NONE || !due_date ? null : Number(v.reminder);

    let reminder_at: string | null = null;
    if (offset != null && due_date) {
      const today = todayKey(zone);
      const occurrence = rule ? nextOccurrence(rule, due_date, due_date > today ? due_date : today) : due_date;
      const at = occurrence ? reminderInstant(occurrence, due_time, offset, zone) : null;
      if (!at || (!rule && isPast(at))) {
        form.setError("reminder", { message: "That reminder time has already passed" });
        return;
      }
      reminder_at = at.toISOString();
    }

    const done = v.status === "done";
    const patch = {
      title: v.title,
      task_type: v.task_type,
      subject_id: v.subject === NONE ? null : v.subject,
      priority: Number(v.priority),
      status: v.status,
      completed_at: done ? (task?.completed_at ?? new Date().toISOString()) : null,
      due_date,
      due_time,
      recurrence_rule: rule,
      reminder_offset_minutes: offset,
      reminder_at,
      estimated_minutes: v.estimate ? Number(v.estimate) : null,
      description: v.description.trim() || null,
    };
    try {
      if (task) {
        await update.mutateAsync({ id: task.id, patch });
        toast.success("Task saved");
      } else {
        await create.mutateAsync({ ...patch, user_id: userId });
        toast.success(`Added “${v.title}”`);
      }
      onDone();
    } catch {
      // The mutation shows the error.
    }
  }

  const ruleText =
    dueDate && frequency !== "none"
      ? describeRule(
          buildRule({ frequency, interval: Number(form.getValues("interval")) || 1, weekdays: form.getValues("weekdays"), end: { type: "never" } }, dueDate),
          dueDate,
        )
      : null;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <DialogHeader>
        <DialogTitle>{task ? "Edit task" : "New task"}</DialogTitle>
        <DialogDescription>Assignments, projects, study sessions and anything else with a deadline.</DialogDescription>
      </DialogHeader>

      <FieldGroup className="my-6">
        <Field data-invalid={!!errors.title}>
          <FieldLabel htmlFor="task-title">Title</FieldLabel>
          <Input id="task-title" autoFocus placeholder="e.g. Submit lab report 3" aria-invalid={!!errors.title} {...form.register("title")} />
          <FieldError errors={[errors.title]} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="task-type">Type</FieldLabel>
            <Controller
              control={form.control}
              name="task_type"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="task-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-priority">Priority</FieldLabel>
            <Controller
              control={form.control}
              name="priority"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="task-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p.value} value={String(p.value)}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-status">Status</FieldLabel>
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="task-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todo">To do</SelectItem>
                    <SelectItem value="in_progress">In progress</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="task-subject">Subject</FieldLabel>
          <Controller
            control={form.control}
            name="subject"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="task-subject">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No subject</SelectItem>
                  {subjects
                    .filter((s) => !s.is_archived || s.id === field.value)
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.due_date}>
            <FieldLabel htmlFor="task-date">Due date</FieldLabel>
            <Input id="task-date" type="date" aria-invalid={!!errors.due_date} {...form.register("due_date")} />
            <FieldError errors={[errors.due_date]} />
          </Field>
          <Field data-invalid={!!errors.due_time}>
            <FieldLabel htmlFor="task-time">Time</FieldLabel>
            <Input id="task-time" type="time" disabled={!dueDate} aria-invalid={!!errors.due_time} {...form.register("due_time")} />
            <FieldError errors={[errors.due_time]} />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="task-repeat">Repeat</FieldLabel>
          <Controller
            control={form.control}
            name="frequency"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  if (value === "weekly" && !form.getValues("weekdays").length && dueDate) form.setValue("weekdays", [weekdayOf(dueDate)]);
                }}
                disabled={!dueDate}
              >
                <SelectTrigger id="task-repeat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {!dueDate && <p className="text-xs text-muted-foreground">Pick a due date to repeat this task.</p>}
        </Field>

        {frequency !== "none" && dueDate && (
          <div className="space-y-4 rounded-lg border p-3">
            {frequency !== "weekdays" && (
              <Field data-invalid={!!errors.interval} className="max-w-48">
                <FieldLabel htmlFor="task-interval">Every</FieldLabel>
                <div className="flex items-center gap-2">
                  <Input id="task-interval" type="number" min={1} max={99} className="w-20" {...form.register("interval")} />
                  <span className="text-sm text-muted-foreground">{UNIT[frequency]}</span>
                </div>
                <FieldError errors={[errors.interval]} />
              </Field>
            )}
            {frequency === "weekly" && (
              <Field>
                <FieldLabel>On</FieldLabel>
                <Controller
                  control={form.control}
                  name="weekdays"
                  render={({ field }) => (
                    <ToggleGroup
                      type="multiple"
                      variant="outline"
                      size="sm"
                      value={field.value.map(String)}
                      onValueChange={(values) => field.onChange(values.map(Number).sort())}
                      className="flex-wrap"
                    >
                      {WEEKDAY_LABELS.map((label, i) => (
                        <ToggleGroupItem key={label} value={String(i)} aria-label={label}>
                          {label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  )}
                />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="task-end">Ends</FieldLabel>
                <Controller
                  control={form.control}
                  name="end"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="task-end">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="never">Never</SelectItem>
                        <SelectItem value="until">On a date</SelectItem>
                        <SelectItem value="count">After a number of times</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              {end === "until" && (
                <Field data-invalid={!!errors.until}>
                  <FieldLabel htmlFor="task-until">Last date</FieldLabel>
                  <Input id="task-until" type="date" min={dueDate} aria-invalid={!!errors.until} {...form.register("until")} />
                  <FieldError errors={[errors.until]} />
                </Field>
              )}
              {end === "count" && (
                <Field data-invalid={!!errors.count}>
                  <FieldLabel htmlFor="task-count">Times</FieldLabel>
                  <Input id="task-count" type="number" min={1} max={500} {...form.register("count")} />
                  <FieldError errors={[errors.count]} />
                </Field>
              )}
            </div>
            {ruleText && <p className="text-xs text-muted-foreground">{ruleText}, starting {dueDate}.</p>}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.reminder}>
            <FieldLabel htmlFor="task-reminder">Reminder</FieldLabel>
            <Controller
              control={form.control}
              name="reminder"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={!dueDate}>
                  <SelectTrigger id="task-reminder" aria-invalid={!!errors.reminder}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>No reminder</SelectItem>
                    {REMINDER_OPTIONS.map((r) => (
                      <SelectItem key={r.value} value={String(r.value)}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError errors={[errors.reminder]} />
          </Field>
          <Field data-invalid={!!errors.estimate}>
            <FieldLabel htmlFor="task-estimate">Estimated minutes</FieldLabel>
            <Input id="task-estimate" inputMode="numeric" placeholder="Optional" aria-invalid={!!errors.estimate} {...form.register("estimate")} />
            <FieldError errors={[errors.estimate]} />
          </Field>
        </div>
        <p className="-mt-3 text-xs text-muted-foreground">
          Reminders arrive in Pulsera&apos;s notifications (and as a device notification while Pulsera is open). Tasks without a time use 09:00.
        </p>

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="task-description">Notes</FieldLabel>
          <Textarea id="task-description" rows={3} placeholder="Optional details" aria-invalid={!!errors.description} {...form.register("description")} />
          <FieldError errors={[errors.description]} />
        </Field>
      </FieldGroup>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner />}
          {task ? "Save" : "Add task"}
        </Button>
      </DialogFooter>
    </form>
  );
}
