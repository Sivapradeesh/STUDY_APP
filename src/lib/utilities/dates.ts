import { tz } from "@date-fns/tz";
import { addDays, format, startOfDay } from "date-fns";

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Calendar date ("yyyy-MM-dd") of an instant in a time zone. */
export function dayKey(instant: Date | string | number, zone: string): string {
  return format(new Date(instant), "yyyy-MM-dd", { in: tz(zone) });
}

export function todayKey(zone: string, now: number = Date.now()): string {
  return dayKey(now, zone);
}

/** UTC instant of local midnight for a calendar date in a time zone. */
export function startOfDayInZone(key: string, zone: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  // Start from noon UTC of that date to stay on the right calendar day, then snap.
  const noon = new Date(Date.UTC(y, m - 1, d, 12));
  return new Date(startOfDay(noon, { in: tz(zone) }).getTime());
}

function keyToUtcDays(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Whole calendar days from one "yyyy-MM-dd" date to another (negative when in the past). */
export function daysBetween(fromKey: string, toKey: string): number {
  return keyToUtcDays(toKey) - keyToUtcDays(fromKey);
}

export function addDaysToKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = addDays(new Date(Date.UTC(y, m - 1, d, 12)), days);
  return date.toISOString().slice(0, 10);
}

/** The last `count` calendar dates ending today, oldest first. */
export function lastNDays(count: number, zone: string, now: number = Date.now()): string[] {
  const today = todayKey(zone, now);
  return Array.from({ length: count }, (_, i) => addDaysToKey(today, i - (count - 1)));
}

export function hourInZone(instant: number, zone: string): number {
  return Number(format(new Date(instant), "H", { in: tz(zone) }));
}

export function greetingFor(instant: number, zone: string): string {
  const hour = hourInZone(instant, zone);
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Thursday, 24 December" in the given zone. */
export function longDate(instant: number, zone: string): string {
  return format(new Date(instant), "EEEE, d MMMM", { in: tz(zone) });
}

export function weekdayShort(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
}

export function formatDayKey(key: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
}

export function relativeDayLabel(key: string, today: string): string {
  const diff = daysBetween(today, key);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return weekdayShort(key);
  return formatDayKey(key);
}

export function isValidTimeZone(zone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function supportedTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    return intl.supportedValuesOf?.("timeZone") ?? ["UTC"];
  } catch {
    return ["UTC"];
  }
}
