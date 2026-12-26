import { describe, expect, it } from "vitest";

import { buildRule, describeRule, nextOccurrence, NO_REPEAT, occurrencesBetween, parseRule, reminderInstant, weekdayOf } from "./recurrence";

describe("recurrence", () => {
  it("builds and reads back weekly rules", () => {
    const rule = buildRule({ frequency: "weekly", interval: 1, weekdays: [2, 0], end: { type: "never" } }, "2027-01-04");
    expect(rule).toBe("FREQ=WEEKLY;BYDAY=MO,WE");
    expect(parseRule(rule, "2027-01-04")).toEqual({ frequency: "weekly", interval: 1, weekdays: [0, 2], end: { type: "never" } });
  });

  it("defaults a weekly rule to the due date's weekday", () => {
    expect(weekdayOf("2027-01-08")).toBe(4); // Friday
    expect(buildRule({ frequency: "weekly", interval: 1, weekdays: [], end: { type: "never" } }, "2027-01-08")).toBe("FREQ=WEEKLY;BYDAY=FR");
  });

  it("recognises every weekday", () => {
    const rule = buildRule({ ...NO_REPEAT, frequency: "weekdays" }, "2027-01-04");
    expect(parseRule(rule, "2027-01-04").frequency).toBe("weekdays");
    expect(occurrencesBetween(rule!, "2027-01-04", "2027-01-04", "2027-01-10")).toEqual([
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
    ]);
  });

  it("expands daily rules with an interval and an end date", () => {
    const rule = buildRule({ frequency: "daily", interval: 2, weekdays: [], end: { type: "until", date: "2027-01-07" } }, "2027-01-01")!;
    expect(occurrencesBetween(rule, "2027-01-01", "2026-12-01", "2027-02-01")).toEqual(["2027-01-01", "2027-01-03", "2027-01-05", "2027-01-07"]);
    expect(parseRule(rule, "2027-01-01").end).toEqual({ type: "until", date: "2027-01-07" });
  });

  it("stops after a count", () => {
    const rule = buildRule({ frequency: "monthly", interval: 1, weekdays: [], end: { type: "count", count: 3 } }, "2027-01-15")!;
    expect(occurrencesBetween(rule, "2027-01-15", "2027-01-01", "2027-12-31")).toEqual(["2027-01-15", "2027-02-15", "2027-03-15"]);
    expect(nextOccurrence(rule, "2027-01-15", "2027-03-16")).toBeNull();
  });

  it("finds the next occurrence on or after a date", () => {
    const rule = "FREQ=WEEKLY;BYDAY=MO";
    expect(nextOccurrence(rule, "2027-01-04", "2027-01-05")).toBe("2027-01-11");
    expect(nextOccurrence(rule, "2027-01-04", "2027-01-11")).toBe("2027-01-11");
  });

  it("describes rules in plain words", () => {
    expect(describeRule("FREQ=WEEKLY;INTERVAL=2;BYDAY=TU", "2027-01-05")).toBe("Every 2 weeks on Tue");
    expect(describeRule("FREQ=DAILY;COUNT=5", "2027-01-05")).toBe("Daily, 5 times");
    expect(describeRule(null, "2027-01-05")).toBeNull();
  });

  it("treats an unreadable rule as not repeating", () => {
    expect(parseRule("garbage", "2027-01-05")).toEqual(NO_REPEAT);
    expect(occurrencesBetween("garbage", "2027-01-05", "2027-01-01", "2027-02-01")).toEqual([]);
  });
});

describe("reminderInstant", () => {
  it("uses the due time in the student's time zone", () => {
    expect(reminderInstant("2027-01-10", "14:30", 30, "Asia/Kolkata").toISOString()).toBe("2027-01-10T08:30:00.000Z");
  });
  it("uses 09:00 when the task has no time, and handles a day earlier", () => {
    expect(reminderInstant("2027-07-01", null, 1440, "Europe/London").toISOString()).toBe("2027-06-30T08:00:00.000Z");
  });
});
