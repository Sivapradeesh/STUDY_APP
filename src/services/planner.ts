import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database";

export type Task = Tables<"tasks">;
export type TaskCompletion = Tables<"task_completions">;
export type Exam = Tables<"exams">;

export type TaskType = "task" | "assignment" | "project" | "study" | "revision" | "reading" | "lab" | "other";
export const TASK_TYPES: { value: TaskType; label: string }[] = [
  { value: "task", label: "Task" },
  { value: "assignment", label: "Assignment" },
  { value: "project", label: "Project" },
  { value: "study", label: "Study" },
  { value: "revision", label: "Revision" },
  { value: "reading", label: "Reading" },
  { value: "lab", label: "Lab" },
  { value: "other", label: "Other" },
];

export const PRIORITIES = [
  { value: 1, label: "Low" },
  { value: 2, label: "Medium" },
  { value: 3, label: "High" },
  { value: 4, label: "Urgent" },
] as const;

export type ExamType = "exam" | "midterm" | "final" | "unit_test" | "quiz" | "viva" | "practical" | "entrance" | "other";
export const EXAM_TYPES: { value: ExamType; label: string }[] = [
  { value: "exam", label: "Exam" },
  { value: "midterm", label: "Midterm" },
  { value: "final", label: "Final" },
  { value: "unit_test", label: "Unit test" },
  { value: "quiz", label: "Quiz" },
  { value: "viva", label: "Viva" },
  { value: "practical", label: "Practical" },
  { value: "entrance", label: "Entrance exam" },
  { value: "other", label: "Other" },
];

export async function listTasks(supabase: PulseraClient, userId: string): Promise<Task[]> {
  return unwrap(
    await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("position", { ascending: true })
      .limit(3000),
  );
}

/** Completed occurrences of repeating tasks. */
export async function listCompletions(supabase: PulseraClient, userId: string): Promise<TaskCompletion[]> {
  return unwrap(await supabase.from("task_completions").select("*").eq("user_id", userId).limit(10000));
}

export async function createTask(supabase: PulseraClient, input: TablesInsert<"tasks">): Promise<Task> {
  return unwrap(await supabase.from("tasks").insert(input).select("*").single());
}

export async function createTasks(supabase: PulseraClient, input: TablesInsert<"tasks">[]): Promise<Task[]> {
  if (!input.length) return [];
  return unwrap(await supabase.from("tasks").insert(input).select("*"));
}

export async function updateTask(supabase: PulseraClient, id: string, patch: TablesUpdate<"tasks">): Promise<Task> {
  return unwrap(await supabase.from("tasks").update(patch).eq("id", id).select("*").single());
}

export async function deleteTask(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("tasks").delete().eq("id", id).select("id"));
}

/** Ticks a task off (or back on). Repeating tasks are ticked per occurrence date. */
export async function setTaskDone(supabase: PulseraClient, task: Task, done: boolean, occurrenceDate: string | null) {
  if (task.recurrence_rule && occurrenceDate) {
    if (done) {
      unwrap(
        await supabase
          .from("task_completions")
          .upsert(
            { task_id: task.id, user_id: task.user_id, occurrence_date: occurrenceDate },
            { onConflict: "task_id,user_id,occurrence_date", ignoreDuplicates: true },
          )
          .select("id"),
      );
    } else {
      unwrap(await supabase.from("task_completions").delete().eq("task_id", task.id).eq("occurrence_date", occurrenceDate).select("id"));
    }
    return null;
  }
  return updateTask(supabase, task.id, done ? { status: "done", completed_at: new Date().toISOString() } : { status: "todo", completed_at: null });
}

export async function listExams(supabase: PulseraClient, userId: string): Promise<Exam[]> {
  return unwrap(await supabase.from("exams").select("*").eq("user_id", userId).order("exam_date", { ascending: true }).limit(1000));
}

export async function createExam(supabase: PulseraClient, input: TablesInsert<"exams">): Promise<Exam> {
  return unwrap(await supabase.from("exams").insert(input).select("*").single());
}

export async function updateExam(supabase: PulseraClient, id: string, patch: TablesUpdate<"exams">): Promise<Exam> {
  return unwrap(await supabase.from("exams").update(patch).eq("id", id).select("*").single());
}

export async function deleteExam(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("exams").delete().eq("id", id).select("id"));
}
