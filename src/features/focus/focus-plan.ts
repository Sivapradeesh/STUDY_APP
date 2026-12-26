/**
 * Pure rules for the focus cycle: how long each phase lasts and what comes
 * next. Kept free of React and Supabase so it can be unit tested.
 */
export type FocusMode = "pomodoro" | "custom" | "stopwatch" | "countdown";
export type SessionKind = "focus" | "short_break" | "long_break";

export type CycleDurations = {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** Focus sessions before a long break. */
  interval: number;
};

export const FOCUS_MODES: { value: FocusMode; label: string; description: string }[] = [
  { value: "pomodoro", label: "Pomodoro", description: "Focus and break cycles from your settings" },
  { value: "custom", label: "Custom", description: "Your own focus and break lengths for this cycle" },
  { value: "countdown", label: "Countdown", description: "A single timer, no breaks" },
  { value: "stopwatch", label: "Stopwatch", description: "Counts up until you stop" },
];

export const KIND_LABEL: Record<SessionKind, string> = {
  focus: "Focus",
  short_break: "Short break",
  long_break: "Long break",
};

export function isCycleMode(mode: string): boolean {
  return mode === "pomodoro" || mode === "custom";
}

const clampMinutes = (minutes: number, max: number) => Math.min(max, Math.max(1, Math.round(minutes)));

/** Planned length in seconds, or null for the stopwatch. */
export function plannedSeconds(
  mode: FocusMode,
  kind: SessionKind,
  durations: CycleDurations,
  countdownMinutes: number,
): number | null {
  if (mode === "stopwatch") return null;
  if (mode === "countdown") return clampMinutes(countdownMinutes, 1440) * 60;
  if (kind === "short_break") return clampMinutes(durations.shortBreakMinutes, 60) * 60;
  if (kind === "long_break") return clampMinutes(durations.longBreakMinutes, 120) * 60;
  return clampMinutes(durations.focusMinutes, 240) * 60;
}

export type NextPhase = { kind: SessionKind; cycle: number };

/** What follows a finished session in a cycle mode; null when the mode has no cycle. */
export function nextPhase(
  finished: { mode: string; kind: string; cycle_number: number | null },
  interval: number,
): NextPhase | null {
  if (!isCycleMode(finished.mode)) return null;
  const cycle = Math.max(1, finished.cycle_number ?? 1);
  const every = Math.max(1, interval);
  if (finished.kind === "focus") {
    return { kind: cycle % every === 0 ? "long_break" : "short_break", cycle };
  }
  // After a long break a new round starts; after a short break the next focus.
  return { kind: "focus", cycle: finished.kind === "long_break" ? 1 : Math.min(100, cycle + 1) };
}
