/**
 * Focus timer arithmetic. The timer never counts ticks: it stores when the
 * current run started (`running_since`) and how much was banked before
 * (`accumulated_seconds`). Elapsed time is always derived from the clock, so it
 * stays correct while the tab sleeps, after a refresh and across devices.
 */
export type TimerSnapshot = {
  status: string;
  accumulated_seconds: number;
  running_since: string | null;
  planned_seconds: number | null;
};

export const MAX_SESSION_SECONDS = 172_800;

export function elapsedSeconds(session: TimerSnapshot, now: number): number {
  let total = session.accumulated_seconds;
  if (session.status === "running" && session.running_since) {
    total += Math.max(0, (now - Date.parse(session.running_since)) / 1000);
  }
  return Math.min(MAX_SESSION_SECONDS, Math.max(0, total));
}

/** Seconds left for timed modes; null for the stopwatch. */
export function remainingSeconds(session: TimerSnapshot, now: number): number | null {
  if (session.planned_seconds == null) return null;
  return Math.max(0, session.planned_seconds - elapsedSeconds(session, now));
}

/** 0–1 progress through a timed session (0 for the stopwatch). */
export function progress(session: TimerSnapshot, now: number): number {
  if (!session.planned_seconds) return 0;
  return Math.min(1, elapsedSeconds(session, now) / session.planned_seconds);
}

/** The duration to record when a session ends: never more than was planned. */
export function finalDuration(session: TimerSnapshot, now: number): number {
  const elapsed = Math.floor(elapsedSeconds(session, now));
  return session.planned_seconds == null ? elapsed : Math.min(elapsed, session.planned_seconds);
}

export function isFinished(session: TimerSnapshot, now: number): boolean {
  return session.planned_seconds != null && elapsedSeconds(session, now) >= session.planned_seconds;
}
