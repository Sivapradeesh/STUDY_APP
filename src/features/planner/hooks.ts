"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import {
  createExam,
  createTask,
  createTasks,
  deleteExam,
  deleteTask,
  listCompletions,
  listExams,
  listTasks,
  setTaskDone,
  updateExam,
  updateTask,
  type Exam,
  type Task,
  type TaskCompletion,
} from "@/services/planner";
import type { TablesInsert, TablesUpdate } from "@/types/database";

const completionsKey = [...qk.tasks, "completions"] as const;

export function useTasks() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.tasks, queryFn: () => listTasks(getSupabase(), userId) });
}

export function useCompletions() {
  const userId = useUserId();
  return useQuery({ queryKey: completionsKey, queryFn: () => listCompletions(getSupabase(), userId) });
}

export function useExams() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.exams, queryFn: () => listExams(getSupabase(), userId) });
}

function useRefreshPlanner() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: qk.tasks });
    void queryClient.invalidateQueries({ queryKey: qk.exams });
    void queryClient.invalidateQueries({ queryKey: ["search"] });
  };
}

export function useCreateTask() {
  const refresh = useRefreshPlanner();
  return useMutation({
    mutationFn: (input: TablesInsert<"tasks">) => createTask(getSupabase(), input),
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useCreateTasks() {
  const refresh = useRefreshPlanner();
  return useMutation({
    mutationFn: (input: TablesInsert<"tasks">[]) => createTasks(getSupabase(), input),
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/** Updates a task and shows the change at once; rolls back if the save fails. */
export function useUpdateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"tasks"> }) => updateTask(getSupabase(), id, patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: qk.tasks, exact: true });
      const previous = queryClient.getQueryData<Task[]>(qk.tasks);
      queryClient.setQueryData<Task[]>(qk.tasks, (list) => list?.map((t) => (t.id === id ? ({ ...t, ...patch } as Task) : t)));
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(qk.tasks, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: qk.tasks, exact: true }),
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTask(getSupabase(), id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<Task[]>(qk.tasks, (list) => list?.filter((t) => t.id !== id));
      void queryClient.invalidateQueries({ queryKey: completionsKey });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/** Ticks a task, or one occurrence of a repeating task, with an instant update. */
export function useToggleTask() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: ({ task, done, date }: { task: Task; done: boolean; date: string | null }) => setTaskDone(getSupabase(), task, done, date),
    onMutate: async ({ task, done, date }) => {
      await queryClient.cancelQueries({ queryKey: qk.tasks });
      const tasks = queryClient.getQueryData<Task[]>(qk.tasks);
      const completions = queryClient.getQueryData<TaskCompletion[]>(completionsKey);
      if (task.recurrence_rule && date) {
        queryClient.setQueryData<TaskCompletion[]>(completionsKey, (list = []) =>
          done
            ? [...list, { id: `local-${task.id}-${date}`, task_id: task.id, occurrence_date: date, user_id: userId, completed_at: new Date().toISOString() }]
            : list.filter((c) => !(c.task_id === task.id && c.occurrence_date === date)),
        );
      } else {
        queryClient.setQueryData<Task[]>(qk.tasks, (list) =>
          list?.map((t) =>
            t.id === task.id ? { ...t, status: done ? "done" : "todo", completed_at: done ? new Date().toISOString() : null } : t,
          ),
        );
      }
      return { tasks, completions };
    },
    onError: (error, _vars, context) => {
      if (context?.tasks) queryClient.setQueryData(qk.tasks, context.tasks);
      if (context?.completions) queryClient.setQueryData(completionsKey, context.completions);
      toast.error(errorMessage(error));
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: qk.tasks }),
  });
}

export function useSaveExam() {
  const refresh = useRefreshPlanner();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: TablesInsert<"exams"> }) =>
      id ? updateExam(getSupabase(), id, values) : createExam(getSupabase(), values),
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteExam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteExam(getSupabase(), id),
    onSuccess: (_, id) => queryClient.setQueryData<Exam[]>(qk.exams, (list) => list?.filter((e) => e.id !== id)),
    onError: (error) => toast.error(errorMessage(error)),
  });
}
