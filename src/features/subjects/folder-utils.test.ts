import { describe, expect, it } from "vitest";

import { canMoveInto, childrenOf, descendantIds, pathTo } from "./folder-utils";

// Unit 1 > Notes > Week 1, plus a sibling Unit 2.
const folders = [
  { id: "u1", parent_id: null, name: "Unit 1", position: 0 },
  { id: "u2", parent_id: null, name: "Unit 2", position: 1 },
  { id: "n", parent_id: "u1", name: "Notes", position: 0 },
  { id: "w1", parent_id: "n", name: "Week 10", position: 1 },
  { id: "w2", parent_id: "n", name: "Week 9", position: 1 },
];

describe("folder tree helpers", () => {
  it("lists children by position, then natural name order", () => {
    expect(childrenOf(folders, null).map((f) => f.id)).toEqual(["u1", "u2"]);
    expect(childrenOf(folders, "n").map((f) => f.name)).toEqual(["Week 9", "Week 10"]);
  });

  it("builds the path from the subject root", () => {
    expect(pathTo(folders, "w1").map((f) => f.id)).toEqual(["u1", "n", "w1"]);
    expect(pathTo(folders, null)).toEqual([]);
  });

  it("finds every folder below a folder", () => {
    expect([...descendantIds(folders, "u1")].sort()).toEqual(["n", "u1", "w1", "w2"]);
  });

  it("refuses to move a folder into itself or its subfolders", () => {
    expect(canMoveInto(folders, "u1", "w1")).toBe(false);
    expect(canMoveInto(folders, "u1", "u1")).toBe(false);
    expect(canMoveInto(folders, "w1", "u2")).toBe(true);
    expect(canMoveInto(folders, "n", null)).toBe(true);
  });

  it("stops on a corrupted cycle instead of looping forever", () => {
    const cyclic = [
      { id: "a", parent_id: "b", name: "A", position: 0 },
      { id: "b", parent_id: "a", name: "B", position: 0 },
    ];
    expect(pathTo(cyclic, "a").length).toBeLessThanOrEqual(129);
  });
});
