import { TZDate } from "@date-fns/tz";
import { RRule, Weekday } from "rrule";

/**
 * Repeating tasks store an RFC 5545 RRULE ("FREQ=WEEKLY;BYDAY=MO,WE") with the
 * task's due date as the start. Occurrences are calendar dates ("yyyy-MM-dd"),
 * worked out in UTC so a time zone can never move a task to another day.
 */
export type RepeatFrequency = "none" | "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
export type RepeatEnd = { type: "never" } | { type: "until"; date: string } | { type: "count"; count: number };

export type RepeatSpec = {
  frequency: RepeatFrequency;
  interval: number;
  /** 0 = Monday … 6 = Sunday, for weekly repeats. */
  weekdays: number[];
  end: RepeatEnd;
};

export const NO_REPEAT: RepeatSpec = { frequency: "none", interval: 1, weekdays: [], end: { type: "never" } };

const DAY_CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function keyToUtc(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const utcToKey = (date: Date) => date.toISOString().slice(0, 10);

/** Monday-first weekday (0-6) of a calendar date. */
export function weekdayOf(key: string) {
  return (keyToUtc(key).getUTCDay() + 6) % 7;
}

export function buildRule(spec: RepeatSpec, dueDate: string): string | null {
  if (spec.frequency === "none") return null;
  const parts: string[] = [];
  const interval = Math.min(99, Math.max(1, Math.round(spec.interval || 1)));
  if (spec.frequency === "weekdays") {
    parts.push("FREQ=WEEKLY", "BYDAY=MO,TU,WE,TH,FR");
  } else {
    parts.push(`FREQ=${spec.frequency.toUpperCase()}`);
    if (interval > 1) parts.push(`INTERVAL=${interval}`);
    if (spec.frequency === "weekly") {
      const days = (spec.weekdays.length ? spec.weekdays : [weekdayOf(dueDate)]).filter((d) => d >= 0 && d <= 6);
      parts.push(`BYDAY=${[...new Set(days)].sort().map((d) => DAY_CODES[d]).join(",")}`);
    }
  }
  if (spec.end.type === "until") parts.push(`UNTIL=${spec.end.date.replace(/-/g, "")}T235959Z`);
  if (spec.end.type === "count") parts.push(`COUNT=${Math.min(999, Math.max(1, Math.round(spec.end.count)))}`);
  return parts.join(";");
}

function rruleOf(rule: string, dueDate: string): RRule | null {
  try {
    const options = RRule.parseString(rule.replace(/^RRULE:/, ""));
    return new RRule({ ...options, dtstart: keyToUtc(dueDate), tzid: null });
  } catch {
    return null;
  }
}

/** Reads a stored rule back into the editor's fields. Unknown rules come back as "none". */
export function parseRule(rule: string | null | undefined, dueDate: string | null): RepeatSpec {
  if (!rule || !dueDate) return NO_REPEAT;
  try {
    const o = RRule.parseString(rule.replace(/^RRULE:/, ""));
    const days = ((o.byweekday as Weekday[] | Weekday | undefined) ?? []) as Weekday[] | Weekday;
    const weekdays = (Array.isArray(days) ? days : [days]).map((d) => (typeof d === "number" ? d : d.weekday));
    const end: RepeatEnd = o.until ? { type: "until", date: utcToKey(o.until) } : o.count ? { type: "count", count: o.count } : { type: "never" };
    const interval = o.interval ?? 1;
    if (o.freq === RRule.DAILY) return { frequency: "daily", interval, weekdays: [], end };
    if (o.freq === RRule.WEEKLY) {
      const isWeekdays = interval === 1 && weekdays.length === 5 && [0, 1, 2, 3, 4].every((d) => weekdays.includes(d));
      return { frequency: isWeekdays ? "weekdays" : "weekly", interval, weekdays: isWeekdays ? [] : weekdays, end };
    }
    if (o.freq === RRule.MONTHLY) return { frequency: "monthly", interval, weekdays: [], end };
    if (o.freq === RRule.YEARLY) return { frequency: "yearly", interval, weekdays: [], end };
  } catch {
    // fall through
  }
  return NO_REPEAT;
}

/** Calendar dates on which a repeating task falls, between two dates (inclusive). At most 500. */
export function occurrencesBetween(rule: string, dueDate: string, from: string, to: string): string[] {
  const r = rruleOf(rule, dueDate);
  if (!r || from > to) return [];
  const out: string[] = [];
  r.between(keyToUtc(from), new Date(keyToUtc(to).getTime() + 86_399_999), true, (date) => {
    out.push(utcToKey(date));
    return out.length < 500;
  });
  return out;
}

/** The first occurrence on or after a date, or null when the series has ended. */
export function nextOccurrence(rule: string, dueDate: string, onOrAfter: string): string | null {
  const r = rruleOf(rule, dueDate);
  const next = r?.after(keyToUtc(onOrAfter), true);
  return next ? utcToKey(next) : null;
}

export function describeRule(rule: string | null | undefined, dueDate: string | null): string | null {
  if (!rule || !dueDate) return null;
  const spec = parseRule(rule, dueDate);
  if (spec.frequency === "none") return "Repeats";
  const every = (unit: string) => (spec.interval > 1 ? `Every ${spec.interval} ${unit}s` : `Every ${unit}`);
  let text =
    spec.frequency === "daily"
      ? spec.interval > 1
        ? every("day")
        : "Daily"
      : spec.frequency === "weekdays"
        ? "Every weekday"
        : spec.frequency === "weekly"
          ? `${spec.interval > 1 ? every("week") : "Weekly"} on ${spec.weekdays.map((d) => WEEKDAY_LABELS[d]).join(", ")}`
          : spec.frequency === "monthly"
            ? spec.interval > 1
              ? every("month")
              : "Monthly"
            : spec.interval > 1
              ? every("year")
              : "Yearly";
  if (spec.end.type === "until") text += ` until ${spec.end.date}`;
  if (spec.end.type === "count") text += `, ${spec.end.count} times`;
  return text;
}

// ── Reminders ────────────────────────────────────────────────────────────────
export const DEFAULT_TIME = "09:00";

/** The instant a reminder fires: the due time (09:00 when none) minus the offset, in the student's time zone. */
export function reminderInstant(date: string, time: string | null, offsetMinutes: number, zone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time ?? DEFAULT_TIME).split(":").map(Number);
  const local = new TZDate(y, m - 1, d, hh, mm, zone);
  return new Date(local.getTime() - offsetMinutes * 60_000);
}

export const REMINDER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "At the due time" },
  { value: 10, label: "10 minutes before" },
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 180, label: "3 hours before" },
  { value: 1440, label: "1 day before" },
  { value: 2880, label: "2 days before" },
  { value: 10080, label: "1 week before" },
];
