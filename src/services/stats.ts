import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";

export type DailyStat = { day: string; seconds: number; sessions: number };

/** Shape returned by the `study_stats` database function. */
export type StudyStats = {
  time_zone: string;
  today: string;
  threshold_seconds: number;
  streak_current: number;
  streak_longest: number;
  today_met: boolean;
  total_seconds: number;
  total_sessions: number;
  daily: DailyStat[];
};

type Breakdown<K extends string, V> = ({ [P in K]: V } & { seconds: number; sessions: number })[];

/** Shape returned by the `study_analytics` database function. */
export type StudyAnalytics = {
  from: string;
  to: string;
  time_zone: string;
  totals: {
    seconds: number;
    sessions: number;
    completed: number;
    stopped: number;
    average_seconds: number;
    longest_seconds: number;
    interruptions: number;
    interruption_seconds: number;
    pauses: number;
    active_days: number;
    break_seconds: number;
  };
  daily: DailyStat[];
  by_subject: Breakdown<"subject_id", string | null>;
  by_hour: Breakdown<"hour", number>;
  by_weekday: Breakdown<"weekday", number>;
  by_mode: Breakdown<"mode", string>;
};

export async function fetchStudyStats(supabase: PulseraClient, days = 7): Promise<StudyStats> {
  const data = unwrap(await supabase.rpc("study_stats", { p_days: days }));
  return data as unknown as StudyStats;
}

export async function fetchStudyAnalytics(supabase: PulseraClient, from: string, to: string): Promise<StudyAnalytics> {
  const data = unwrap(await supabase.rpc("study_analytics", { p_from: from, p_to: to }));
  return data as unknown as StudyAnalytics;
}
