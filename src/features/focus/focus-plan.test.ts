import { describe, expect, it } from "vitest";

import { nextPhase, plannedSeconds } from "./focus-plan";

const durations = { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, interval: 4 };

describe("focus cycle", () => {
  it("uses the configured lengths", () => {
    expect(plannedSeconds("pomodoro", "focus", durations, 0)).toBe(1500);
    expect(plannedSeconds("pomodoro", "short_break", durations, 0)).toBe(300);
    expect(plannedSeconds("custom", "long_break", durations, 0)).toBe(900);
    expect(plannedSeconds("countdown", "focus", durations, 90)).toBe(5400);
    expect(plannedSeconds("stopwatch", "focus", durations, 90)).toBeNull();
  });

  it("clamps silly values", () => {
    expect(plannedSeconds("countdown", "focus", durations, 0)).toBe(60);
    expect(plannedSeconds("pomodoro", "focus", { ...durations, focusMinutes: 9999 }, 0)).toBe(240 * 60);
  });

  it("alternates focus and short breaks, with a long break every interval", () => {
    expect(nextPhase({ mode: "pomodoro", kind: "focus", cycle_number: 1 }, 4)).toEqual({ kind: "short_break", cycle: 1 });
    expect(nextPhase({ mode: "pomodoro", kind: "short_break", cycle_number: 1 }, 4)).toEqual({ kind: "focus", cycle: 2 });
    expect(nextPhase({ mode: "pomodoro", kind: "focus", cycle_number: 4 }, 4)).toEqual({ kind: "long_break", cycle: 4 });
    expect(nextPhase({ mode: "custom", kind: "long_break", cycle_number: 4 }, 4)).toEqual({ kind: "focus", cycle: 1 });
  });

  it("has no next phase outside cycle modes", () => {
    expect(nextPhase({ mode: "countdown", kind: "focus", cycle_number: null }, 4)).toBeNull();
    expect(nextPhase({ mode: "stopwatch", kind: "focus", cycle_number: null }, 4)).toBeNull();
  });
});
