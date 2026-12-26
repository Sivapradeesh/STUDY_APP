"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import {
  deleteSession,
  finishSession,
  HISTORY_PAGE,
  listSessions,
  pauseSession,
  recordInterruption,
  resumeSession,
  startSession,
  type StartSessionInput,
  type StudySession,
} from "@/services/focus";
import { useFocusStore } from "./focus-store";

function useSessionCache() {
  const queryClient = useQueryClient();
  const setClockOffset = useFocusStore((s) => s.setClockOffset);
  return {
    set(session: StudySession | null) {
      queryClient.setQueryData(qk.activeSession, session);
      // A fresh run_since was just stamped by the database: measure clock skew.
      if (session?.status === "running" && session.running_since) {
        setClockOffset({ sessionId: session.id, ms: Date.now() - Date.parse(session.running_since) });
      }
    },
    refreshStats() {
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
      void queryClient.invalidateQueries({ queryKey: qk.sessions });
      void queryClient.invalidateQueries({ queryKey: [...qk.subjects, "summaries"] });
    },
    resync() {
      void queryClient.invalidateQueries({ queryKey: qk.activeSession });
    },
  };
}

export function useStartSession() {
  const cache = useSessionCache();
  return useMutation({
    mutationFn: (input: StartSessionInput) => startSession(getSupabase(), input),
    onSuccess: (session) => cache.set(session),
    onError: (error) => {
      const code = (error as { code?: string }).code;
      toast.error(code === "23505" ? "A session is already running. Finish it before starting another." : errorMessage(error));
      cache.resync();
    },
  });
}

export function usePauseSession() {
  const cache = useSessionCache();
  return useMutation({
    mutationFn: (id: string) => pauseSession(getSupabase(), id),
    onSuccess: (session) => cache.set(session),
    onError: (error) => {
      toast.error(errorMessage(error));
      cache.resync();
    },
  });
}

export function useResumeSession() {
  const cache = useSessionCache();
  return useMutation({
    mutationFn: (id: string) => resumeSession(getSupabase(), id),
    onSuccess: (session) => cache.set(session),
    onError: (error) => {
      toast.error(errorMessage(error));
      cache.resync();
    },
  });
}

export function useFinishSession() {
  const cache = useSessionCache();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "completed" | "stopped" }) => finishSession(getSupabase(), id, status),
    onSuccess: () => {
      cache.set(null);
      cache.refreshStats();
    },
    onError: (error) => {
      toast.error(errorMessage(error));
      cache.resync();
    },
  });
}

export function useRecordInterruption() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, seconds }: { id: string; seconds: number }) => recordInterruption(getSupabase(), id, seconds),
    onSuccess: (session) => {
      if (session) queryClient.setQueryData(qk.activeSession, session);
    },
  });
}

export function useDeleteSession() {
  const cache = useSessionCache();
  return useMutation({
    mutationFn: ({ id }: { id: string; active?: boolean }) => deleteSession(getSupabase(), id),
    onSuccess: (_data, { active }) => {
      if (active) cache.set(null);
      cache.refreshStats();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useSessionHistory() {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...qk.sessions, "history"],
    queryFn: ({ pageParam }) => listSessions(getSupabase(), userId, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === HISTORY_PAGE ? pages.length : undefined),
  });
}
