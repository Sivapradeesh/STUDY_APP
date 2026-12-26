"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { useSubjects } from "@/features/subjects/hooks";
import { EXAM_TYPES, type Exam } from "@/services/planner";

import { useSaveExam } from "./hooks";

const NONE = "__none__";
const REMINDER_DAYS = [
  { value: 14, label: "2 weeks before" },
  { value: 7, label: "1 week before" },
  { value: 3, label: "3 days before" },
  { value: 1, label: "The day before" },
  { value: 0, label: "On the day" },
];

const schema = z.object({
  title: z.string().trim().min(1, "Give the exam a name").max(200, "Use 200 characters or fewer"),
  exam_type: z.string(),
  subject: z.string(),
  exam_date: z.string().min(1, "Pick the exam date"),
  start_time: z.string(),
  duration: z.string().regex(/^\d{0,3}$/, "Minutes as a whole number"),
  location: z.string().trim().max(200, "Use 200 characters or fewer"),
  syllabus: z.string().max(5000, "Use 5,000 characters or fewer"),
  reminder_days: z.array(z.number()),
});
type Values = z.infer<typeof schema>;

export function ExamDialog({
  open,
  onOpenChange,
  exam,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exam?: Exam | null;
  defaultDate?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        {open && <ExamForm key={exam?.id ?? "new"} exam={exam} defaultDate={defaultDate} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function ExamForm({ exam, defaultDate, onDone }: { exam?: Exam | null; defaultDate?: string; onDone: () => void }) {
  const userId = useUserId();
  const { data: subjects = [] } = useSubjects();
  const save = useSaveExam();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: exam?.title ?? "",
      exam_type: exam?.exam_type ?? "exam",
      subject: exam?.subject_id ?? NONE,
      exam_date: exam?.exam_date ?? defaultDate ?? "",
      start_time: exam?.start_time?.slice(0, 5) ?? "",
      duration: exam?.duration_minutes ? String(exam.duration_minutes) : "",
      location: exam?.location ?? "",
      syllabus: exam?.syllabus ?? "",
      reminder_days: exam?.reminder_days ?? [7, 1],
    },
  });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit(v: Values) {
    const duration = v.duration ? Number(v.duration) : null;
    if (duration != null && (duration < 5 || duration > 720)) {
      form.setError("duration", { message: "Between 5 and 720 minutes" });
      return;
    }
    try {
      await save.mutateAsync({
        id: exam?.id,
        values: {
          user_id: userId,
          title: v.title,
          exam_type: v.exam_type,
          subject_id: v.subject === NONE ? null : v.subject,
          exam_date: v.exam_date,
          start_time: v.start_time || null,
          duration_minutes: duration,
          location: v.location || null,
          syllabus: v.syllabus.trim() || null,
          // The database clears reminders already sent when the date changes.
          reminder_days: [...v.reminder_days].sort((a, b) => b - a),
        },
      });
      toast.success(exam ? "Exam saved" : `Added “${v.title}”`);
      onDone();
    } catch {
      // The mutation shows the error.
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <DialogHeader>
        <DialogTitle>{exam ? "Edit exam" : "New exam"}</DialogTitle>
        <DialogDescription>Exams show on your calendar with a countdown, and remind you as they get close.</DialogDescription>
      </DialogHeader>

      <FieldGroup className="my-6">
        <Field data-invalid={!!errors.title}>
          <FieldLabel htmlFor="exam-title">Name</FieldLabel>
          <Input id="exam-title" autoFocus placeholder="e.g. Cloud Computing end semester" aria-invalid={!!errors.title} {...form.register("title")} />
          <FieldError errors={[errors.title]} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="exam-type">Type</FieldLabel>
            <Controller
              control={form.control}
              name="exam_type"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="exam-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXAM_TYPES.map((t) => (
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
            <FieldLabel htmlFor="exam-subject">Subject</FieldLabel>
            <Controller
              control={form.control}
              name="subject"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="exam-subject">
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
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field data-invalid={!!errors.exam_date}>
            <FieldLabel htmlFor="exam-date">Date</FieldLabel>
            <Input id="exam-date" type="date" aria-invalid={!!errors.exam_date} {...form.register("exam_date")} />
            <FieldError errors={[errors.exam_date]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="exam-time">Start time</FieldLabel>
            <Input id="exam-time" type="time" {...form.register("start_time")} />
          </Field>
          <Field data-invalid={!!errors.duration}>
            <FieldLabel htmlFor="exam-duration">Minutes</FieldLabel>
            <Input id="exam-duration" inputMode="numeric" placeholder="e.g. 180" aria-invalid={!!errors.duration} {...form.register("duration")} />
            <FieldError errors={[errors.duration]} />
          </Field>
        </div>
        <Field data-invalid={!!errors.location}>
          <FieldLabel htmlFor="exam-location">Location</FieldLabel>
          <Input id="exam-location" placeholder="Optional, e.g. Hall B" aria-invalid={!!errors.location} {...form.register("location")} />
          <FieldError errors={[errors.location]} />
        </Field>
        <Field data-invalid={!!errors.syllabus}>
          <FieldLabel htmlFor="exam-syllabus">Syllabus / topics</FieldLabel>
          <Textarea id="exam-syllabus" rows={3} placeholder="Units, chapters or topics to cover" aria-invalid={!!errors.syllabus} {...form.register("syllabus")} />
          <FieldError errors={[errors.syllabus]} />
        </Field>
        <Field>
          <FieldLabel>Remind me</FieldLabel>
          <Controller
            control={form.control}
            name="reminder_days"
            render={({ field }) => (
              <div className="grid gap-2 sm:grid-cols-2">
                {REMINDER_DAYS.map((r) => (
                  <label key={r.value} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={field.value.includes(r.value)}
                      onCheckedChange={(checked) =>
                        field.onChange(checked ? [...field.value, r.value] : field.value.filter((d) => d !== r.value))
                      }
                    />
                    {r.label}
                  </label>
                ))}
              </div>
            )}
          />
          <p className="text-xs text-muted-foreground">Exam reminders arrive at 08:00 in your time zone.</p>
        </Field>
      </FieldGroup>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner />}
          {exam ? "Save" : "Add exam"}
        </Button>
      </DialogFooter>
    </form>
  );
}
