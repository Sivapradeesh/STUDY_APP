import { describe, expect, it } from "vitest";

import { elapsedSeconds, finalDuration, isFinished, MAX_SESSION_SECONDS, progress, remainingSeconds, type TimerSnapshot } from "./timer";

const t0 = Date.parse("2026-12-25T10:00:00Z");
const running = (sinceOffsetSeconds: number, accumulated = 0, planned: number | null = 1500): TimerSnapshot => ({
  status: "running",
  accumulated_seconds: accumulated,
  running_since: new Date(t0 + sinceOffsetSeconds * 1000).toISOString(),
  planned_seconds: planned,
});

describe("timer arithmetic", () => {
  it("derives elapsed time from the clock, not from ticks", () => {
    expect(elapsedSeconds(running(0), t0 + 90_000)).toBe(90);
  });

  it("adds time banked before a pause", () => {
    expect(elapsedSeconds(running(0, 300), t0 + 60_000)).toBe(360);
  });

  it("ignores the clock while paused", () => {
    const paused: TimerSnapshot = { status: "paused", accumulated_seconds: 420, running_since: null, planned_seconds: 1500 };
    expect(elapsedSeconds(paused, t0 + 10_000_000)).toBe(420);
  });

  it("survives a clock that is behind the start time", () => {
    expect(elapsedSeconds(running(60), t0)).toBe(0);
  });

  it("caps very long sessions", () => {
    expect(elapsedSeconds(running(0), t0 + (MAX_SESSION_SECONDS + 999) * 1000)).toBe(MAX_SESSION_SECONDS);
  });

  it("reports remaining time and progress for timed modes", () => {
    const now = t0 + 600_000;
    expect(remainingSeconds(running(0), now)).toBe(900);
    expect(progress(running(0), now)).toBeCloseTo(0.4);
    expect(isFinished(running(0), now)).toBe(false);
    expect(isFinished(running(0), t0 + 1_500_000)).toBe(true);
  });

  it("has no remaining time for the stopwatch", () => {
    expect(remainingSeconds(running(0, 0, null), t0 + 5000)).toBeNull();
    expect(progress(running(0, 0, null), t0 + 5000)).toBe(0);
  });

  it("never records more than was planned", () => {
    expect(finalDuration(running(0), t0 + 2_000_000)).toBe(1500);
    expect(finalDuration(running(0, 0, null), t0 + 2_000_500)).toBe(2000);
  });
});
