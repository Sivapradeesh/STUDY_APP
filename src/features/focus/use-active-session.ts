"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { features } from "@/config/features";
import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { unwrapMaybe } from "@/lib/supabase/errors";
import type { StudySession } from "@/services/focus";

export type { StudySession };

/** The user's running or paused session, if any (at most one exists per user). */
export function useActiveSession() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.activeSession,
    queryFn: async () =>
      unwrapMaybe(
        await getSupabase()
          .from("study_sessions")
          .select("*")
          .eq("user_id", userId)
          .in("status", ["running", "paused"])
          .maybeSingle(),
      ),
    enabled: features.focus,
    staleTime: 10_000,
  });
}

/**
 * Keeps the timer in step across devices and tabs: any change to the user's
 * sessions (started, paused or finished elsewhere) refreshes the local copy.
 */
export function useSessionRealtime() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!features.focus || !userId) return;
    const supabase = getSupabase();
    const channel = supabase
      .channel(`study-sessions:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "study_sessions", filter: `user_id=eq.${userId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: qk.activeSession });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);
}
