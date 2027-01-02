import { describe, expect, it } from "vitest";

import { defaultLayout, isDefaultLayout, layoutRows, moveItem, parseLayout } from "./layout";

describe("dashboard layout", () => {
  it("falls back to every section in the default order", () => {
    expect(parseLayout([])).toEqual(defaultLayout());
    expect(parseLayout(null)).toEqual(defaultLayout());
    expect(isDefaultLayout(parseLayout("nonsense"))).toBe(true);
  });

  it("keeps the saved order and visibility, drops unknown entries and adds new sections", () => {
    const layout = parseLayout([{ id: "recent", visible: false }, { id: "bogus" }, { id: "summary" }, { id: "recent" }]);
    expect(layout.slice(0, 2)).toEqual([
      { id: "recent", visible: false },
      { id: "summary", visible: true },
    ]);
    expect(layout).toHaveLength(defaultLayout().length);
  });

  it("moves sections within bounds", () => {
    const base = defaultLayout();
    expect(moveItem(base, 0, -1)).toBe(base);
    expect(moveItem(base, 0, 1).map((i) => i.id).slice(0, 2)).toEqual(["quickActions", "summary"]);
  });

  it("pairs neighbouring half-width sections into one row", () => {
    const rows = layoutRows(defaultLayout(), () => true);
    expect(rows).toContainEqual(["weekly", "subjects"]);
    const split = layoutRows(parseLayout([{ id: "weekly" }, { id: "recent" }, { id: "subjects" }]), () => true);
    expect(split.slice(0, 3)).toEqual([["weekly"], ["recent"], ["subjects"]]);
    expect(layoutRows(defaultLayout(), (id) => id !== "weekly")).toContainEqual(["subjects"]);
  });
});
