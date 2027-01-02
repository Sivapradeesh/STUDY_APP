"use client";

import { queryOptions, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Target, Trophy } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { refreshAchievements, refreshChallenges } from "@/services/achievements";
import { achievementInfo, challengeInfo } from "./catalogue";
import { takeFresh } from "./announce";

export const dailyChallengesKey = ["daily-challenges"] as const;

function achievementsQuery(userId: string) {
  return queryOptions({
    queryKey: qk.achievements,
    queryFn: async () => {
      const rows = await refreshAchievements(getSupabase());
      const unlocked = rows.filter((r) => r.unlocked_at).map((r) => r.code);
      for (const code of takeFresh("achievements", userId, unlocked)) {
        toast.success(`Achievement unlocked: ${achievementInfo(code).title}`, { description: achievementInfo(code).description, icon: <Trophy className="size-4" /> });
      }
      return rows;
    },
  });
}

function challengesQuery(userId: string, queryClient: QueryClient) {
  return queryOptions({
    queryKey: dailyChallengesKey,
    queryFn: async () => {
      const rows = await refreshChallenges(getSupabase());
      const done = rows.filter((r) => r.completed_at).map((r) => `${r.challenge_date}:${r.code}`);
      const today = rows[0]?.challenge_date;
      const fresh = takeFresh("challenges", userId, done, (key) => !today || key.startsWith(today));
      for (const key of fresh) {
        const row = rows.find((r) => `${r.challenge_date}:${r.code}` === key);
        if (row) toast.success("Challenge complete", { description: challengeInfo(row.code).title(row.target), icon: <Target className="size-4" /> });
      }
      // A completed challenge can unlock "Challenger".
      if (fresh.length) void queryClient.invalidateQueries({ queryKey: qk.achievements });
      return rows;
    },
  });
}

export function useAchievements() {
  return useQuery(achievementsQuery(useUserId()));
}

export function useDailyChallenges() {
  const queryClient = useQueryClient();
  return useQuery(challengesQuery(useUserId(), queryClient));
}

const EVERY = 10 * 60_000;

/**
 * Checks for new achievements and completed challenges while Pulsera is open:
 * shortly after sign-in, every 10 minutes, and when the tab comes back into view.
 */
export function AchievementAgent() {
  const userId = useUserId();
  const queryClient = useQueryClient();

  useEffect(() => {
    let last = 0;
    function run() {
      if (!navigator.onLine || document.visibilityState !== "visible" || Date.now() - last < 2 * 60_000) return;
      last = Date.now();
      void queryClient.prefetchQuery({ ...challengesQuery(userId, queryClient), staleTime: 0 });
      void queryClient.prefetchQuery({ ...achievementsQuery(userId), staleTime: 0 });
    }
    const first = window.setTimeout(run, 20_000);
    const timer = window.setInterval(run, EVERY);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [userId, queryClient]);

  return null;
}
