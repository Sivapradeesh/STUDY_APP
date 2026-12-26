import { describe, expect, it } from "vitest";

import {
  FULL_QUAD,
  adjust,
  applyHomography,
  blackAndWhite,
  createPixels,
  detectDocument,
  homography,
  isConvex,
  otsuThreshold,
  processPage,
  rotateQuarter,
  warpPerspective,
  type Pixels,
  type Quad,
} from "./image-ops";

function fill(img: Pixels, value: number) {
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = value;
    img.data[i + 3] = 255;
  }
}

function pointInPolygon(x: number, y: number, poly: { x: number; y: number }[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Dark desk with a light, slightly tilted page. */
function photo(corners: { x: number; y: number }[], w = 200, h = 160) {
  const img = createPixels(w, h);
  fill(img, 40);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (pointInPolygon(x + 0.5, y + 0.5, corners)) {
        const k = (y * w + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 230;
      }
  return img;
}

describe("homography", () => {
  it("maps the four corners exactly", () => {
    const from = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const to = [{ x: 2, y: 1 }, { x: 18, y: 3 }, { x: 15, y: 19 }, { x: 1, y: 14 }];
    const h = homography(from, to);
    from.forEach((p, i) => {
      const q = applyHomography(h, p.x, p.y);
      expect(q.x).toBeCloseTo(to[i].x, 6);
      expect(q.y).toBeCloseTo(to[i].y, 6);
    });
  });
});

describe("detectDocument", () => {
  it("finds a tilted page on a dark background", () => {
    const corners = [{ x: 40, y: 20 }, { x: 165, y: 30 }, { x: 155, y: 140 }, { x: 30, y: 128 }];
    const quad = detectDocument(photo(corners));
    expect(quad).not.toBeNull();
    quad!.forEach((p, i) => {
      expect(Math.abs(p.x * 200 - corners[i].x)).toBeLessThan(6);
      expect(Math.abs(p.y * 160 - corners[i].y)).toBeLessThan(6);
    });
  });

  it("gives up on a plain image", () => {
    const img = createPixels(50, 50);
    fill(img, 128);
    expect(detectDocument(img)).toBeNull();
  });
});

describe("warp and filters", () => {
  it("flattens the page to a rectangle of the right shape", () => {
    const img = photo([{ x: 40, y: 20 }, { x: 160, y: 20 }, { x: 160, y: 140 }, { x: 40, y: 140 }]);
    const quad = [{ x: 0.2, y: 0.125 }, { x: 0.8, y: 0.125 }, { x: 0.8, y: 0.875 }, { x: 0.2, y: 0.875 }] as Quad;
    const out = warpPerspective(img, quad, 1000);
    expect(out.width).toBe(120);
    expect(out.height).toBe(120);
    // Inside the page everything is light.
    expect(out.data[(60 * 120 + 60) * 4]).toBeGreaterThan(200);
  });

  it("rotates by quarter turns", () => {
    const img = createPixels(3, 2);
    img.data[0] = 255; // top-left red
    const turned = rotateQuarter(img, 1);
    expect([turned.width, turned.height]).toEqual([2, 3]);
    expect(turned.data[(0 * 2 + 1) * 4]).toBe(255); // now top-right
  });

  it("makes ink black and paper white despite a shadow", () => {
    const img = createPixels(120, 120);
    for (let y = 0; y < 120; y++)
      for (let x = 0; x < 120; x++) {
        const paper = 230 - x; // light fades to the right (a shadow)
        const ink = x % 30 === 15 && y > 20 && y < 100;
        const v = ink ? paper - 120 : paper;
        const k = (y * 120 + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
        img.data[k + 3] = 255;
      }
    blackAndWhite(img);
    expect(img.data[(60 * 120 + 105) * 4]).toBe(0); // ink in the shadow
    expect(img.data[(60 * 120 + 110) * 4]).toBe(255); // paper in the shadow
  });

  it("adjusts brightness", () => {
    const img = createPixels(1, 1);
    fill(img, 100);
    adjust(img, 50, 0);
    expect(img.data[0]).toBeGreaterThan(150);
  });

  it("runs the whole pipeline", () => {
    const img = photo([{ x: 40, y: 20 }, { x: 165, y: 30 }, { x: 155, y: 140 }, { x: 30, y: 128 }]);
    const out = processPage(img, { quad: FULL_QUAD, turns: 1, filter: "enhance", brightness: 0, contrast: 10 }, 100);
    expect(Math.max(out.width, out.height)).toBe(100);
    expect(out.width).toBeLessThan(out.height);
  });

  it("checks shapes", () => {
    expect(isConvex(FULL_QUAD)).toBe(true);
    expect(isConvex([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }])).toBe(false);
    expect(otsuThreshold(Uint8ClampedArray.from([10, 10, 10, 200, 200, 200]))).toBeGreaterThanOrEqual(10);
  });
});
