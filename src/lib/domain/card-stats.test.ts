import { describe, expect, it } from "vitest";

import { cardAccuracy, cardDifficulty, shuffled } from "./card-stats";

const base = { state: "review", ease_factor: 2.5, lapses: 0, correct_count: 0, incorrect_count: 0 };

describe("card difficulty", () => {
  it("has none until the card has been answered twice", () => {
    expect(cardDifficulty({ ...base, state: "new" })).toBeNull();
    expect(cardDifficulty(base)).toBeNull();
    expect(cardDifficulty({ ...base, correct_count: 1 })).toBeNull();
  });

  it("calls a card easy only after repeated correct answers", () => {
    expect(cardDifficulty({ ...base, correct_count: 1, incorrect_count: 1 })).toBe("medium");
    expect(cardDifficulty({ ...base, correct_count: 4 })).toBe("easy");
  });

  it("calls a card hard when it keeps being forgotten or rated hard", () => {
    expect(cardDifficulty({ ...base, lapses: 2, correct_count: 5, incorrect_count: 2 })).toBe("hard");
    expect(cardDifficulty({ ...base, ease_factor: 2.05, correct_count: 3 })).toBe("hard");
    expect(cardDifficulty({ ...base, correct_count: 1, incorrect_count: 2 })).toBe("hard");
    expect(cardDifficulty({ ...base, ease_factor: 2.3, lapses: 1, correct_count: 3, incorrect_count: 1 })).toBe("medium");
  });

  it("reports accuracy as a percentage", () => {
    expect(cardAccuracy({ correct_count: 0, incorrect_count: 0 })).toBeNull();
    expect(cardAccuracy({ correct_count: 2, incorrect_count: 1 })).toBe(67);
  });
});

describe("shuffle", () => {
  it("keeps every item and leaves the input alone", () => {
    const input = [1, 2, 3, 4, 5];
    let seed = 0.3;
    const out = shuffled(input, () => (seed = (seed * 9301 + 0.49297) % 1));
    expect(out.slice().sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});
