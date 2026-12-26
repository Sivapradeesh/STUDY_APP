"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { fetchActiveGoals, setOverallGoal } from "@/services/goals";

export function useGoals() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.goals, queryFn: () => fetchActiveGoals(getSupabase(), userId) });
}

/** The overall daily goal in minutes (0 when none is set). */
export function useDailyGoalMinutes() {
  const { data, isPending } = useGoals();
  const goal = data?.find((g) => g.period === "daily" && g.subject_id === null);
  return { minutes: goal?.target_minutes ?? 0, isPending };
}

export function useSetOverallGoal() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ period, minutes }: { period: "daily" | "weekly" | "monthly"; minutes: number }) =>
      setOverallGoal(getSupabase(), userId, period, minutes),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.goals }),
  });
}
