import { describe, expect, it } from "vitest";

import { addDaysToKey, dayKey, daysBetween, lastNDays, relativeDayLabel, startOfDayInZone } from "./dates";

describe("calendar dates in a time zone", () => {
  it("uses the user's zone for the calendar day", () => {
    const instant = Date.parse("2026-12-24T20:00:00Z");
    expect(dayKey(instant, "UTC")).toBe("2026-12-24");
    expect(dayKey(instant, "Asia/Kolkata")).toBe("2026-12-25");
  });

  it("finds local midnight", () => {
    expect(startOfDayInZone("2026-12-25", "Asia/Kolkata").toISOString()).toBe("2026-12-24T18:30:00.000Z");
  });

  it("does day arithmetic across month and year ends", () => {
    expect(addDaysToKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-25", "2027-01-01")).toBe(7);
    expect(lastNDays(3, "UTC", Date.parse("2026-03-01T12:00:00Z"))).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
  });

  it("labels nearby days", () => {
    expect(relativeDayLabel("2026-12-25", "2026-12-25")).toBe("Today");
    expect(relativeDayLabel("2026-12-26", "2026-12-25")).toBe("Tomorrow");
    expect(relativeDayLabel("2026-12-24", "2026-12-25")).toBe("Yesterday");
  });
});
