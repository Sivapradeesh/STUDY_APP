import { describe, expect, it } from "vitest";

import { diffSeen } from "./announce";

describe("unlock announcements", () => {
  it("stays quiet the first time and remembers what is unlocked", () => {
    expect(diffSeen(null, ["first_note", "first_focus"])).toEqual({ fresh: [], next: ["first_note", "first_focus"] });
  });

  it("announces only codes not seen before", () => {
    expect(diffSeen(["first_note"], ["first_note", "first_deck", "first_deck"])).toEqual({ fresh: ["first_deck"], next: ["first_note", "first_deck"] });
    expect(diffSeen(["first_note"], ["first_note"]).fresh).toEqual([]);
  });
});
