import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import type { StudyAnalytics } from "@/services/stats";
import { axisScale, buildPdfReport, niceStep } from "./pdf-report";

function sample(days: number): StudyAnalytics {
  const daily = Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    return { day: d, seconds: i % 3 === 0 ? 1500 + i * 30 : 0, sessions: i % 3 === 0 ? 1 : 0 };
  });
  const seconds = daily.reduce((n, d) => n + d.seconds, 0);
  const sessions = daily.reduce((n, d) => n + d.sessions, 0);
  return {
    from: daily[0].day,
    to: daily[daily.length - 1].day,
    time_zone: "Asia/Kolkata",
    totals: { seconds, sessions, completed: sessions, stopped: 0, average_seconds: seconds / sessions, longest_seconds: 2400, interruptions: 1, interruption_seconds: 60, pauses: 2, active_days: sessions, break_seconds: 300 },
    daily,
    by_subject: [
      { subject_id: "a", seconds: seconds * 0.7, sessions: 3 },
      { subject_id: null, seconds: seconds * 0.3, sessions: 1 },
    ],
    by_hour: [{ hour: 21, seconds, sessions }],
    by_weekday: [{ weekday: 1, seconds, sessions }],
    by_mode: [{ mode: "pomodoro", seconds, sessions }],
  };
}

const base = {
  rangeLabel: "30 days",
  grouping: "day" as const,
  goals: [{ period: "daily" as const, targetMinutes: 60, met: 3, total: 30 }],
  tasksCompleted: 4,
  streak: { current: 2, longest: 5 },
  formatDay: (key: string) => key,
  generatedLabel: "31 Dec 2026",
};

describe("PDF study report", () => {
  it("builds a valid PDF, even with names the standard fonts can't draw", async () => {
    const bytes = await buildPdfReport({ ...base, data: sample(30), subjectName: (id) => (id ? "கணினி அறிவியல் 📘 Cloud" : "No subject") });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getTitle()).toBe("Pulsera study report");
  });

  it("handles an empty range and a year-long range", async () => {
    const empty = sample(7);
    empty.daily = empty.daily.map((d) => ({ ...d, seconds: 0, sessions: 0 }));
    empty.totals = { ...empty.totals, seconds: 0, sessions: 0, completed: 0, average_seconds: 0, active_days: 0 };
    empty.by_subject = [];
    empty.by_hour = [];
    empty.by_mode = [];
    await expect(buildPdfReport({ ...base, data: empty, goals: [], streak: null, tasksCompleted: null, subjectName: () => "x" })).resolves.toBeInstanceOf(Uint8Array);
    const year = await buildPdfReport({ ...base, grouping: "month", data: sample(365), subjectName: () => "Maths" });
    expect((await PDFDocument.load(year)).getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("picks round grid steps whose labels never repeat", () => {
    expect(niceStep(100)).toBe(50);
    expect(niceStep(37)).toBe(10);
    expect(niceStep(7)).toBe(2);
    for (const max of [0.2, 1.17, 3, 59, 119, 125, 600, 3000]) {
      const { step, label } = axisScale(max);
      const top = Math.ceil(max / step) * step;
      const labels: string[] = [];
      for (let v = 0; v <= top + 0.001; v += step) labels.push(label(v));
      expect(new Set(labels).size).toBe(labels.length);
    }
    expect(axisScale(1.17).label(1)).toBe("1m");
    expect(axisScale(600).label(90)).toBe("1.5h");
  });
});
