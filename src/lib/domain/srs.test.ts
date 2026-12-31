import { describe, expect, it } from "vitest";

import { formatInterval, schedule, type SrsCard } from "./srs";

const fresh: SrsCard = { state: "new", ease_factor: 2.5, interval_days: 0, repetitions: 0, lapses: 0 };

describe("spaced repetition", () => {
  it("keeps new cards in learning on Again and Hard", () => {
    expect(schedule(fresh, 1)).toMatchObject({ state: "learning", dueInMinutes: 1 });
    expect(schedule(fresh, 2)).toMatchObject({ state: "learning", dueInMinutes: 6 });
  });

  it("graduates on Good (1 day) and Easy (4 days)", () => {
    expect(schedule(fresh, 3)).toMatchObject({ state: "review", interval_days: 1, repetitions: 1, dueInMinutes: 1440 });
    expect(schedule(fresh, 4)).toMatchObject({ state: "review", interval_days: 4, ease_factor: 2.65 });
  });

  it("grows review intervals by the ease factor", () => {
    const review: SrsCard = { state: "review", ease_factor: 2.5, interval_days: 4, repetitions: 2, lapses: 0 };
    expect(schedule(review, 3).interval_days).toBe(10);
    expect(schedule(review, 2)).toMatchObject({ interval_days: 5, ease_factor: 2.35 });
    expect(schedule(review, 4)).toMatchObject({ interval_days: 13, ease_factor: 2.65 });
  });

  it("lapses to relearning, halves the interval and lowers ease", () => {
    const review: SrsCard = { state: "review", ease_factor: 1.4, interval_days: 10, repetitions: 5, lapses: 1 };
    const lapsed = schedule(review, 1);
    expect(lapsed).toMatchObject({ state: "relearning", interval_days: 5, ease_factor: 1.3, lapses: 2, dueInMinutes: 10 });
    expect(schedule(lapsed, 3)).toMatchObject({ state: "review", interval_days: 5 });
  });

  it("formats intervals", () => {
    expect(formatInterval(1)).toBe("1 min");
    expect(formatInterval(1440)).toBe("1 day");
    expect(formatInterval(1440 * 10)).toBe("10 days");
    expect(formatInterval(1440 * 90)).toBe("3 mo");
  });
});
