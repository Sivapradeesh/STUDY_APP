"use client";

import { useQuery } from "@tanstack/react-query";

import { features } from "@/config/features";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { fetchStudyStats } from "@/services/stats";

/** Streak, totals and the last `days` days of focus time, in the profile time zone. */
export function useStudyStats(days = 7) {
  return useQuery({
    queryKey: qk.stats(`summary-${days}`),
    queryFn: () => fetchStudyStats(getSupabase(), days),
    enabled: features.focus,
    staleTime: 60_000,
  });
}
