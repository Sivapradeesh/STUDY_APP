"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import type { Json, TablesInsert, TablesUpdate } from "@/types/database";
import {
  createTest,
  deleteAttempt,
  deleteTest,
  getTest,
  listAttempts,
  listTests,
  saveAttempt,
  updateTest,
  type AttemptAnswers,
  type TestQuestion,
} from "@/services/revision";

export function useTests() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.practiceTests, queryFn: () => listTests(getSupabase(), userId) });
}

export function useTest(id: string | null) {
  return useQuery({ queryKey: qk.practiceTest(id ?? ""), queryFn: () => getTest(getSupabase(), id as string), enabled: !!id });
}

export function useAttempts(testId?: string) {
  const userId = useUserId();
  return useQuery({ queryKey: [...qk.practiceTests, "attempts", testId ?? "all"], queryFn: () => listAttempts(getSupabase(), userId, testId) });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: qk.practiceTests });
}

export const questionsJson = (questions: TestQuestion[]) => questions as unknown as NonNullable<Json>;

export function useSaveTest() {
  const userId = useUserId();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: Omit<TablesInsert<"practice_tests">, "user_id"> | TablesUpdate<"practice_tests"> }) =>
      id ? updateTest(getSupabase(), id, values) : createTest(getSupabase(), { ...(values as Omit<TablesInsert<"practice_tests">, "user_id">), user_id: userId }),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteTest() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => deleteTest(getSupabase(), id), onSuccess: invalidate, onError: (error) => toast.error(errorMessage(error)) });
}

export function useSaveAttempt() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (values: { test_id: string; answers: AttemptAnswers; score: number; max_score: number; started_at: string; duration_seconds: number }) =>
      saveAttempt(getSupabase(), values),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteAttempt() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => deleteAttempt(getSupabase(), id), onSuccess: invalidate, onError: (error) => toast.error(errorMessage(error)) });
}
