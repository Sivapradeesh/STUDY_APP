import { describe, expect, it } from "vitest";

import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { keepOnPage, MIN_PICTURE_SIZE, movedRect, parseImages, placePicture, resizedRect } from "./pictures";

describe("notebook pictures", () => {
  it("keeps only well-formed pictures", () => {
    const good = { id: "a", path: "u/notes/n/a.webp", x: 10, y: 20, w: 300, h: 200 };
    expect(parseImages([good, { ...good, w: 0 }, { ...good, path: "" }, { ...good, x: Number.NaN }, null, "junk", { id: "b" }])).toEqual([good]);
    expect(parseImages(null)).toEqual([]);
    expect(parseImages({})).toEqual([]);
  });

  it("places a new picture centred and scaled to fit the page", () => {
    const big = placePicture({ width: 4000, height: 3000 }, { x: PAGE_WIDTH / 2, y: PAGE_HEIGHT / 2 });
    expect(big.w).toBeLessThanOrEqual(PAGE_WIDTH * 0.7 + 0.1);
    expect(big.h / big.w).toBeCloseTo(0.75, 2);
    expect(big.x + big.w / 2).toBeCloseTo(PAGE_WIDTH / 2, 0);

    // Small pictures keep their own size.
    expect(placePicture({ width: 200, height: 100 }, { x: 600, y: 600 })).toEqual({ x: 500, y: 550, w: 200, h: 100 });

    // Near an edge, it's pushed back onto the page.
    const corner = placePicture({ width: 400, height: 400 }, { x: 0, y: PAGE_HEIGHT });
    expect(corner.x).toBe(0);
    expect(corner.y + corner.h).toBeCloseTo(PAGE_HEIGHT, 0);
  });

  it("never lets a picture be dragged fully off the page", () => {
    const rect = { x: 100, y: 100, w: 200, h: 100 };
    expect(movedRect(rect, 50, -20)).toEqual({ x: 150, y: 80, w: 200, h: 100 });
    const far = movedRect(rect, -5000, 9000);
    expect(far.x + far.w).toBeGreaterThanOrEqual(40);
    expect(far.y).toBeLessThanOrEqual(PAGE_HEIGHT - 40);
    expect(keepOnPage({ x: PAGE_WIDTH + 500, y: -900, w: 100, h: 100 })).toEqual({ x: PAGE_WIDTH - 40, y: -60, w: 100, h: 100 });
  });

  it("resizes from the corner without changing the shape", () => {
    const rect = { x: 0, y: 0, w: 400, h: 200 };
    const wider = resizedRect(rect, 100, 0);
    expect(wider).toEqual({ x: 0, y: 0, w: 500, h: 250 });
    // A mostly vertical drag still scales evenly.
    expect(resizedRect(rect, 0, 100)).toEqual({ x: 0, y: 0, w: 600, h: 300 });
    // Can't shrink below the minimum on either side.
    const tiny = resizedRect(rect, -1000, 0);
    expect(Math.min(tiny.w, tiny.h)).toBeGreaterThanOrEqual(MIN_PICTURE_SIZE - 0.1);
    expect(tiny.h / tiny.w).toBeCloseTo(0.5, 2);
  });
});
