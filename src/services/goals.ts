import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Tables } from "@/types/database";

export type StudyGoal = Tables<"study_goals">;

export async function fetchActiveGoals(supabase: PulseraClient, userId: string): Promise<StudyGoal[]> {
  return unwrap(await supabase.from("study_goals").select("*").eq("user_id", userId).eq("is_active", true));
}

/**
 * Sets (or clears, with 0) the overall goal for a period. Only one active goal
 * per period exists, enforced by a unique index.
 */
export async function setOverallGoal(
  supabase: PulseraClient,
  userId: string,
  period: "daily" | "weekly" | "monthly",
  minutes: number,
) {
  const existing = unwrapMaybe(
    await supabase
      .from("study_goals")
      .select("id")
      .eq("user_id", userId)
      .eq("period", period)
      .eq("is_active", true)
      .is("subject_id", null)
      .maybeSingle(),
  );

  if (minutes <= 0) {
    if (existing) unwrap(await supabase.from("study_goals").update({ is_active: false }).eq("id", existing.id).select("id"));
    return null;
  }
  if (existing) {
    return unwrap(
      await supabase.from("study_goals").update({ target_minutes: minutes }).eq("id", existing.id).select("*").single(),
    );
  }
  return unwrap(
    await supabase.from("study_goals").insert({ user_id: userId, period, target_minutes: minutes }).select("*").single(),
  );
}
