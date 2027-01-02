import { describe, expect, it } from "vitest";

import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { imageSize, letterHeight, readableStrokes, textToDoc } from "./handwriting";
import type { Stroke } from "./ink";
import {
  clampMove,
  duplicateSelected,
  IDENTITY,
  isUsableLasso,
  MAX_SCALE,
  pointInPolygon,
  recolourSelected,
  removeSelected,
  resizeScale,
  selectionBounds,
  strokesInLasso,
  transformSelected,
} from "./lasso";

const line = (id: string, x0: number, x1: number, y: number, t: Stroke["t"] = "pen"): Stroke => {
  const p: number[] = [];
  for (let x = x0; x <= x1; x += 10) p.push(x, y, 0.5);
  return { id, t, c: "#000", s: 4, p };
};

// A square loop from (0, 0) to (100, 100).
const square = [0, 0, 100, 0, 100, 100, 0, 100];

describe("lasso", () => {
  it("tests points against the loop", () => {
    expect(pointInPolygon(50, 50, square)).toBe(true);
    expect(pointInPolygon(150, 50, square)).toBe(false);
    expect(pointInPolygon(-1, 50, square)).toBe(false);
  });

  it("ignores a tap or a tiny loop", () => {
    expect(isUsableLasso([10, 10, 12, 11])).toBe(false);
    expect(isUsableLasso(square)).toBe(true);
    expect(strokesInLasso([line("a", 10, 90, 50)], [10, 10, 12, 11, 11, 12])).toEqual([]);
  });

  it("takes strokes mostly inside the loop and leaves ones it only clips", () => {
    const strokes = [line("inside", 10, 90, 50), line("clipped", 80, 300, 50), line("outside", 200, 300, 50)];
    expect(strokesInLasso(strokes, square)).toEqual(["inside"]);
  });

  it("takes a dot if it is inside", () => {
    const dot: Stroke = { id: "dot", t: "pen", c: "#000", s: 4, p: [50, 50, 0.5] };
    expect(strokesInLasso([dot], square)).toEqual(["dot"]);
  });

  it("measures the selection, including the pen width", () => {
    const box = selectionBounds([line("a", 10, 90, 50), line("b", 200, 300, 60)], new Set(["a"]));
    expect(box).toEqual({ minX: 6, minY: 46, maxX: 94, maxY: 54 });
    expect(selectionBounds([line("a", 10, 90, 50)], new Set(["z"]))).toBeNull();
  });

  it("moves only the selected strokes and keeps the others as they were", () => {
    const a = line("a", 10, 90, 50);
    const b = line("b", 10, 90, 80);
    const out = transformSelected([a, b], new Set(["a"]), { ...IDENTITY, dx: 100, dy: 20 });
    expect(out[0].p.slice(0, 2)).toEqual([110, 70]);
    expect(out[0].id).toBe("a");
    expect(out[1]).toBe(b);
    expect(transformSelected([a, b], new Set(["a"]), IDENTITY)[0]).toBe(a);
  });

  it("resizes about the top-left corner and scales the pen width too", () => {
    const a = line("a", 100, 200, 100);
    const [out] = transformSelected([a], new Set(["a"]), { dx: 0, dy: 0, scale: 2, originX: 100, originY: 100 });
    expect(out.p.slice(0, 2)).toEqual([100, 100]);
    expect(out.p[out.p.length - 3]).toBe(300);
    expect(out.s).toBe(8);
  });

  it("keeps a moved selection on the page", () => {
    const box = { minX: 10, minY: 10, maxX: 110, maxY: 60 };
    expect(clampMove(box, -50, -50)).toEqual({ dx: -10, dy: -10 });
    expect(clampMove(box, 5000, 0)).toEqual({ dx: PAGE_WIDTH - 110, dy: 0 });
    expect(clampMove(box, 20, 30)).toEqual({ dx: 20, dy: 30 });
  });

  it("limits resizing to the page and a sensible range", () => {
    const box = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
    expect(resizeScale(box, 100, 0)).toBe(2);
    expect(resizeScale(box, -500, -500)).toBeCloseTo(0.2);
    expect(resizeScale(box, 100_000, 0)).toBe(MAX_SCALE);
    const nearEdge = { minX: PAGE_WIDTH - 200, minY: PAGE_HEIGHT - 200, maxX: PAGE_WIDTH - 100, maxY: PAGE_HEIGHT - 100 };
    expect(resizeScale(nearEdge, 1000, 1000)).toBe(2);
  });

  it("deletes, recolours and duplicates the selection", () => {
    const a = line("a", 10, 90, 50);
    const b = line("b", 10, 90, 80);
    const ids = new Set(["a"]);
    expect(removeSelected([a, b], ids).map((s) => s.id)).toEqual(["b"]);
    const recoloured = recolourSelected([a, b], ids, "#f00");
    expect(recoloured[0].c).toBe("#f00");
    expect(recoloured[1]).toBe(b);

    let n = 0;
    const copy = duplicateSelected([a, b], ids, () => `new${++n}`);
    expect(copy.ids).toEqual(["new1"]);
    expect(copy.strokes).toHaveLength(3);
    expect(copy.strokes[2].p.slice(0, 2)).toEqual([42, 82]);
  });
});

describe("handwriting to text", () => {
  it("leaves highlighter marks out unless they are all there is", () => {
    const pen = line("pen", 0, 50, 10);
    const marker = line("hl", 0, 50, 10, "highlighter");
    expect(readableStrokes([pen, marker]).map((s) => s.id)).toEqual(["pen"]);
    expect(readableStrokes([marker]).map((s) => s.id)).toEqual(["hl"]);
  });

  it("estimates letter height from the strokes", () => {
    const upright = (id: string, x: number): Stroke => ({ id, t: "pen", c: "#000", s: 4, p: [x, 100, 0.5, x, 190, 0.5] });
    expect(letterHeight([upright("a", 0), upright("b", 20), line("bar", 0, 60, 100)])).toBe(90);
    expect(letterHeight([line("flat", 0, 60, 100)])).toBeNull();
  });

  it("sizes the picture to the ink with a margin, capped for upload", () => {
    expect(imageSize({ minX: 100, minY: 100, maxX: 300, maxY: 150 })).toEqual({ width: 396, height: 171, scale: 1.5 });
    // Letters 88 units tall come out about 44 pixels tall.
    expect(imageSize({ minX: 100, minY: 100, maxX: 300, maxY: 150 }, 88).scale).toBe(0.5);
    const whole = imageSize({ minX: 0, minY: 0, maxX: PAGE_WIDTH, maxY: PAGE_HEIGHT });
    expect(Math.max(whole.width, whole.height)).toBe(2000);
  });

  it("turns text into typed-note paragraphs, keeping blank lines", () => {
    expect(textToDoc("First line\n\nSecond")).toEqual({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "First line" }] }, { type: "paragraph" }, { type: "paragraph", content: [{ type: "text", text: "Second" }] }],
    });
  });
});
