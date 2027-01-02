import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import type { Database } from "@/types/database";

export type AchievementRow = Database["public"]["Functions"]["refresh_achievements"]["Returns"][number];
export type ChallengeRow = Database["public"]["Functions"]["refresh_daily_challenges"]["Returns"][number];

/** Recomputes progress from the user's activity, records new unlocks and returns every achievement. */
export async function refreshAchievements(supabase: PulseraClient): Promise<AchievementRow[]> {
  return unwrap(await supabase.rpc("refresh_achievements"));
}

/** Today's challenges (created on first call of the day) with live progress; completes those that are met. */
export async function refreshChallenges(supabase: PulseraClient): Promise<ChallengeRow[]> {
  return unwrap(await supabase.rpc("refresh_daily_challenges"));
}

/** How many daily challenges were completed, in total and per day over the last `days` days. */
export async function challengeHistory(supabase: PulseraClient, userId: string, since: string) {
  const rows = unwrap(
    await supabase.from("daily_challenges").select("challenge_date, completed_at").eq("user_id", userId).gte("challenge_date", since).order("challenge_date"),
  );
  const { count, error } = await supabase.from("daily_challenges").select("id", { count: "exact", head: true }).eq("user_id", userId).not("completed_at", "is", null);
  if (error) throw error;
  return { rows, totalCompleted: count ?? 0 };
}
