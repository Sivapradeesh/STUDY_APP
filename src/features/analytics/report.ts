import { addDaysToKey, daysBetween } from "@/lib/utilities/dates";
import type { DailyStat, StudyAnalytics } from "@/services/stats";

export type RangeKey = "7d" | "30d" | "90d" | "12m";

export const RANGES: { value: RangeKey; label: string; days: number }[] = [
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "90d", label: "90 days", days: 90 },
  { value: "12m", label: "12 months", days: 365 },
];

/** Inclusive date keys for a range ending today. */
export function rangeBounds(range: RangeKey, today: string): { from: string; to: string } {
  const days = RANGES.find((r) => r.value === range)?.days ?? 7;
  return { from: addDaysToKey(today, -(days - 1)), to: today };
}

export type Bucket = { key: string; label: string; seconds: number; sessions: number; days: number };

/** ISO-week Monday for a YYYY-MM-DD key. */
export function weekStart(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDaysToKey(key, -((dow + 6) % 7));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDay(key: string) {
  const [, m, d] = key.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/**
 * Groups daily totals by day, ISO week or calendar month. Days are kept in
 * order and empty days are included, so a quiet week shows as zero, not a gap.
 */
export function bucketize(daily: DailyStat[], by: "day" | "week" | "month"): Bucket[] {
  if (by === "day") {
    return daily.map((d) => ({ key: d.day, label: shortDay(d.day), seconds: d.seconds, sessions: d.sessions, days: 1 }));
  }
  const map = new Map<string, Bucket>();
  for (const d of daily) {
    const key = by === "week" ? weekStart(d.day) : d.day.slice(0, 7);
    const label = by === "week" ? `Week of ${shortDay(key)}` : `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
    const bucket = map.get(key) ?? { key, label, seconds: 0, sessions: 0, days: 0 };
    bucket.seconds += d.seconds;
    bucket.sessions += d.sessions;
    bucket.days += 1;
    map.set(key, bucket);
  }
  return [...map.values()];
}

/** Sensible grouping for a range length, so charts stay readable. */
export function defaultGrouping(range: RangeKey): "day" | "week" | "month" {
  return range === "12m" ? "month" : range === "90d" ? "week" : "day";
}

export type GoalResult = { period: "daily" | "weekly" | "monthly"; targetMinutes: number; met: number; total: number };

/**
 * How many periods in the range reached the goal. Only complete periods and the
 * current one count; a week that started before the range is judged on the days
 * inside the range, which the label makes clear ("of N weeks in range").
 */
export function goalCompletion(
  allDays: DailyStat[],
  goals: { period: "daily" | "weekly" | "monthly"; minutes: number }[],
  since?: string,
): GoalResult[] {
  // Days before the account existed can't have missed a goal.
  const daily = since ? allDays.filter((d) => d.day >= since) : allDays;
  return goals
    .filter((g) => g.minutes > 0)
    .map((g) => {
      const buckets = g.period === "daily" ? bucketize(daily, "day") : bucketize(daily, g.period === "weekly" ? "week" : "month");
      const met = buckets.filter((b) => b.seconds >= g.minutes * 60).length;
      return { period: g.period, targetMinutes: g.minutes, met, total: buckets.length };
    });
}

/** Longest run of consecutive days with any focus time inside the range. */
export function longestActiveRun(daily: DailyStat[]): number {
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of daily) {
    if (d.seconds > 0) {
      run = prev && daysBetween(prev, d.day) === 1 && run > 0 ? run + 1 : 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
    prev = d.day;
  }
  return best;
}

const MODE_LABELS: Record<string, string> = { pomodoro: "Pomodoro", custom: "Custom timer", stopwatch: "Stopwatch", countdown: "Countdown" };
export const modeLabel = (mode: string) => MODE_LABELS[mode] ?? mode;

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n\r]/.test(text) || /^[=+\-@]/.test(text) ? `"${text.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : text;
}

function csv(rows: (string | number)[][]) {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

const minutes = (seconds: number) => Math.round(seconds / 60);

/**
 * A plain CSV report a spreadsheet can open. Subject names are the user's own
 * text, so cells that could be read as formulas are neutralised.
 */
export function buildCsvReport(
  data: StudyAnalytics,
  subjectName: (id: string | null) => string,
  goals: GoalResult[],
  tasksCompleted: number,
): string {
  const t = data.totals;
  const sections: (string | number)[][][] = [
    [
      ["Pulsera study report"],
      ["From", data.from],
      ["To", data.to],
      ["Time zone", data.time_zone],
    ],
    [
      ["Summary", "Value"],
      ["Focus minutes", minutes(t.seconds)],
      ["Focus sessions", t.sessions],
      ["Completed sessions", t.completed],
      ["Stopped early", t.stopped],
      ["Average session (min)", minutes(t.average_seconds)],
      ["Longest session (min)", minutes(t.longest_seconds)],
      ["Active days", t.active_days],
      ["Break minutes", minutes(t.break_seconds)],
      ["Pauses", t.pauses],
      ["Interruptions", t.interruptions],
      ["Planner items completed", tasksCompleted],
    ],
    [["Goal", "Target (min)", "Periods reached", "Periods in range"], ...goals.map((g) => [g.period, g.targetMinutes, g.met, g.total])],
    [["Subject", "Focus minutes", "Sessions"], ...data.by_subject.map((s) => [subjectName(s.subject_id), minutes(s.seconds), s.sessions])],
    [["Timer", "Focus minutes", "Sessions"], ...data.by_mode.map((m) => [modeLabel(m.mode), minutes(m.seconds), m.sessions])],
    [["Date", "Focus minutes", "Sessions"], ...data.daily.map((d) => [d.day, minutes(d.seconds), d.sessions])],
  ];
  return sections.map(csv).join("\r\n\r\n") + "\r\n";
}
