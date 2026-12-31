import { describe, expect, it } from "vitest";

import type { StudyAnalytics } from "@/services/stats";
import { bucketize, buildCsvReport, goalCompletion, longestActiveRun, rangeBounds, weekStart } from "./report";

const day = (d: string, minutes: number, sessions = minutes ? 1 : 0) => ({ day: d, seconds: minutes * 60, sessions });

describe("analytics report", () => {
  it("builds inclusive ranges ending today", () => {
    expect(rangeBounds("7d", "2026-12-31")).toEqual({ from: "2026-12-25", to: "2026-12-31" });
    expect(rangeBounds("30d", "2026-12-31").from).toBe("2026-12-02");
  });

  it("finds the Monday of a week", () => {
    expect(weekStart("2026-12-31")).toBe("2026-12-28"); // Thursday
    expect(weekStart("2026-12-28")).toBe("2026-12-28"); // Monday
    expect(weekStart("2027-01-03")).toBe("2026-12-28"); // Sunday
  });

  it("groups by week and month, keeping empty days", () => {
    const daily = [day("2026-12-27", 30), day("2026-12-28", 0), day("2026-12-29", 45), day("2027-01-01", 15)];
    const weeks = bucketize(daily, "week");
    expect(weeks.map((w) => [w.key, w.seconds / 60, w.days])).toEqual([
      ["2026-12-21", 30, 1],
      ["2026-12-28", 60, 3],
    ]);
    const months = bucketize(daily, "month");
    expect(months.map((m) => [m.label, m.seconds / 60])).toEqual([
      ["Dec 2026", 75],
      ["Jan 2027", 15],
    ]);
  });

  it("counts goal periods reached", () => {
    const daily = [day("2026-12-28", 60), day("2026-12-29", 20), day("2026-12-30", 90)];
    expect(goalCompletion(daily, [{ period: "daily", minutes: 60 }, { period: "weekly", minutes: 150 }, { period: "monthly", minutes: 0 }])).toEqual([
      { period: "daily", targetMinutes: 60, met: 2, total: 3 },
      { period: "weekly", targetMinutes: 150, met: 1, total: 1 },
    ]);
  });

  it("ignores days before the account existed", () => {
    const daily = [day("2026-12-28", 0), day("2026-12-29", 60), day("2026-12-30", 10)];
    expect(goalCompletion(daily, [{ period: "daily", minutes: 30 }], "2026-12-29")).toEqual([{ period: "daily", targetMinutes: 30, met: 1, total: 2 }]);
  });

  it("finds the longest run of active days", () => {
    expect(longestActiveRun([day("2026-12-25", 5), day("2026-12-26", 5), day("2026-12-27", 0), day("2026-12-28", 5)])).toBe(2);
    expect(longestActiveRun([])).toBe(0);
  });

  it("writes a CSV that neutralises formulas in subject names", () => {
    const data: StudyAnalytics = {
      from: "2026-12-30",
      to: "2026-12-31",
      time_zone: "Asia/Kolkata",
      totals: { seconds: 3600, sessions: 2, completed: 2, stopped: 0, average_seconds: 1800, longest_seconds: 2400, interruptions: 0, interruption_seconds: 0, pauses: 1, active_days: 1, break_seconds: 300 },
      daily: [day("2026-12-30", 60, 2), day("2026-12-31", 0)],
      by_subject: [{ subject_id: "a", seconds: 3600, sessions: 2 }],
      by_hour: [],
      by_weekday: [],
      by_mode: [{ mode: "pomodoro", seconds: 3600, sessions: 2 }],
    };
    const out = buildCsvReport(data, () => '=HYPERLINK("x")', [], 3);
    expect(out).toContain(`"'=HYPERLINK(""x"")",60,2`);
    expect(out).toContain("Focus minutes,60");
    expect(out).toContain("Planner items completed,3");
    expect(out).toContain("Pomodoro,60,2");
    expect(out).toContain("2026-12-31,0,0");
  });
});
