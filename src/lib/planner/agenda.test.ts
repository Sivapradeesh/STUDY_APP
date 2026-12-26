import { describe, expect, it } from "vitest";

import { agendaBetween, nextReminder, overdueItems, type PlannerTask } from "./agenda";

const task = (over: Partial<PlannerTask>): PlannerTask => ({
  id: "t",
  title: "Task",
  status: "todo",
  due_date: "2027-01-10",
  due_time: null,
  recurrence_rule: null,
  completed_at: null,
  priority: 2,
  reminder_at: null,
  reminder_sent_at: null,
  reminder_offset_minutes: null,
  ...over,
});

describe("agendaBetween", () => {
  it("expands repeating tasks and marks completed occurrences", () => {
    const items = agendaBetween(
      [task({ id: "r", recurrence_rule: "FREQ=DAILY", due_date: "2027-01-08" }), task({ id: "once", due_date: "2027-01-09", priority: 4 })],
      [{ task_id: "r", occurrence_date: "2027-01-09" }],
      "2027-01-09",
      "2027-01-10",
      "2027-01-10",
    );
    expect(items.map((i) => [i.key, i.done, i.overdue])).toEqual([
      ["once", false, true],
      ["r:2027-01-09", true, false],
      ["r:2027-01-10", false, false],
    ]);
  });

  it("leaves out undated tasks and dates outside the range", () => {
    expect(agendaBetween([task({ due_date: null }), task({ id: "late", due_date: "2027-02-01" })], [], "2027-01-01", "2027-01-31", "2027-01-01")).toEqual([]);
  });
});

describe("overdueItems", () => {
  it("lists unfinished one-off tasks and the last week of missed repeats", () => {
    const items = overdueItems(
      [
        task({ id: "old", due_date: "2026-11-01" }),
        task({ id: "done", due_date: "2027-01-05", status: "done", completed_at: "2027-01-05T10:00:00Z" }),
        task({ id: "r", due_date: "2026-12-01", recurrence_rule: "FREQ=DAILY" }),
      ],
      [{ task_id: "r", occurrence_date: "2027-01-09" }],
      "2027-01-10",
    );
    expect(items.map((i) => i.key)).toEqual(["old", "r:2027-01-03", "r:2027-01-04", "r:2027-01-05", "r:2027-01-06", "r:2027-01-07", "r:2027-01-08"]);
  });
});

describe("nextReminder", () => {
  const base = task({ recurrence_rule: "FREQ=WEEKLY;BYDAY=MO", due_date: "2027-01-04", due_time: "10:00", reminder_offset_minutes: 60 });

  it("moves a fired reminder to the next occurrence", () => {
    const next = nextReminder(
      { ...base, reminder_at: "2027-01-04T09:00:00Z", reminder_sent_at: "2027-01-04T09:00:30Z" },
      [],
      new Date("2027-01-05T12:00:00Z"),
      "UTC",
      "2027-01-05",
    );
    expect(next).toBe("2027-01-11T09:00:00.000Z");
  });

  it("skips occurrences already ticked off", () => {
    const next = nextReminder(
      { ...base, reminder_at: "2027-01-04T09:00:00Z", reminder_sent_at: "2027-01-04T09:00:30Z" },
      [{ task_id: "t", occurrence_date: "2027-01-11" }],
      new Date("2027-01-05T12:00:00Z"),
      "UTC",
      "2027-01-05",
    );
    expect(next).toBe("2027-01-18T09:00:00.000Z");
  });

  it("leaves a future, unsent reminder alone", () => {
    expect(nextReminder({ ...base, reminder_at: "2027-01-11T09:00:00Z" }, [], new Date("2027-01-05T12:00:00Z"), "UTC", "2027-01-05")).toBeNull();
  });

  it("ignores one-off tasks", () => {
    expect(nextReminder(task({ reminder_offset_minutes: 0 }), [], new Date(), "UTC", "2027-01-05")).toBeNull();
  });
});
