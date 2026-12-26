import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import type { Tables } from "@/types/database";

export type StudySession = Tables<"study_sessions">;

export type StartSessionInput = {
  mode: string;
  kind: string;
  plannedSeconds: number | null;
  subjectId: string | null;
  taskId?: string | null;
  cycleNumber: number | null;
  deviceId: string | null;
};

export async function startSession(supabase: PulseraClient, input: StartSessionInput): Promise<StudySession> {
  return unwrap(
    await supabase.rpc("focus_start", {
      p_mode: input.mode,
      p_kind: input.kind,
      p_planned_seconds: input.plannedSeconds,
      p_subject_id: input.subjectId,
      p_task_id: input.taskId ?? null,
      p_cycle_number: input.cycleNumber,
      p_device_id: input.deviceId,
    }),
  );
}

export async function pauseSession(supabase: PulseraClient, id: string) {
  return unwrap(await supabase.rpc("focus_pause", { p_id: id }));
}

export async function resumeSession(supabase: PulseraClient, id: string) {
  return unwrap(await supabase.rpc("focus_resume", { p_id: id }));
}

export async function finishSession(supabase: PulseraClient, id: string, status: "completed" | "stopped", note?: string | null) {
  return unwrap(await supabase.rpc("focus_finish", { p_id: id, p_status: status, p_note: note ?? null }));
}

export async function recordInterruption(supabase: PulseraClient, id: string, seconds: number) {
  return unwrap(await supabase.rpc("focus_interrupt", { p_id: id, p_seconds: Math.round(seconds) }));
}

/** Deletes a session (used to discard one that was started by mistake, or to remove history). */
export async function deleteSession(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("study_sessions").delete().eq("id", id).select("id"));
}

export const HISTORY_PAGE = 20;

export async function listSessions(supabase: PulseraClient, userId: string, page: number) {
  const from = page * HISTORY_PAGE;
  return unwrap(
    await supabase
      .from("study_sessions")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["completed", "stopped"])
      .order("started_at", { ascending: false })
      .range(from, from + HISTORY_PAGE - 1),
  );
}
