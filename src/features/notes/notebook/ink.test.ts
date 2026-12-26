import { describe, expect, it } from "vitest";

import { eraseArea, eraseWhole, hasRealPressure, parseStrokes, pathFromOutline, strokeHit, type Stroke } from "./ink";

const line = (id: string, y: number, pressure = 0.5): Stroke => ({
  id,
  t: "pen",
  c: "#000",
  s: 4,
  p: [0, y, pressure, 50, y, pressure, 100, y, pressure, 150, y, pressure, 200, y, pressure],
});

describe("ink", () => {
  it("keeps only valid strokes when parsing stored data", () => {
    expect(parseStrokes([line("a", 10), { id: "x" }, null, "junk"])).toHaveLength(1);
    expect(parseStrokes(null)).toEqual([]);
  });

  it("hits a stroke within the eraser radius only", () => {
    expect(strokeHit(line("a", 100), 120, 104, 3)).toBe(true);
    expect(strokeHit(line("a", 100), 120, 130, 3)).toBe(false);
  });

  it("removes whole strokes with the stroke eraser", () => {
    const strokes = [line("a", 100), line("b", 300)];
    expect(eraseWhole(strokes, 100, 100, 5).map((s) => s.id)).toEqual(["b"]);
    expect(eraseWhole(strokes, 100, 200, 5)).toBe(strokes);
  });

  it("splits a stroke with the area eraser", () => {
    let n = 0;
    const result = eraseArea([line("a", 100)], 100, 100, 10, () => `n${++n}`);
    expect(result).toHaveLength(2);
    expect(result[0].p.slice(0, 2)).toEqual([0, 100]);
    expect(result[1].p.slice(-3, -1)).toEqual([200, 100]);
  });

  it("detects real pen pressure", () => {
    expect(hasRealPressure(line("a", 0, 0.5))).toBe(false);
    expect(hasRealPressure({ p: [0, 0, 0.2, 1, 1, 0.6] })).toBe(true);
  });

  it("builds a closed SVG path", () => {
    const d = pathFromOutline([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    expect(d.startsWith("M 0.0 0.0 Q")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
  });
});
