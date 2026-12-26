import { PDFDocument, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";

import {
  addPageNumbers,
  addWatermark,
  chunkPages,
  composePages,
  drawMarks,
  imagesToPdf,
  mapPath,
  mergePdfs,
  pageNumberLabel,
  parsePageList,
  parseRangeGroups,
  splitPdf,
} from "./tools";

async function makePdf(pages: number, size: [number, number] = [200, 300]) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage(size);
  return doc.save();
}

// 1×1 white PNG.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="),
  (c) => c.charCodeAt(0),
);

describe("page lists", () => {
  it("parses single pages, ranges and open ranges", () => {
    expect(parsePageList("1-3, 5, 8-", 9)).toEqual([0, 1, 2, 4, 7, 8]);
    expect(parsePageList("2 - 4", 5)).toEqual([1, 2, 3]);
    expect(parsePageList("3,1,3", 5)).toEqual([2, 0]);
  });

  it("keeps groups for splitting", () => {
    expect(parseRangeGroups("1-2, 3", 3)).toEqual([[0, 1], [2]]);
  });

  it("explains bad input", () => {
    expect(() => parsePageList("", 3)).toThrow(/Enter the pages/);
    expect(() => parsePageList("4", 3)).toThrow(/3 pages/);
    expect(() => parsePageList("3-1", 3)).toThrow(/first page is after/);
    expect(() => parsePageList("a", 3)).toThrow(/isn't a page/);
  });

  it("chunks pages", () => {
    expect(chunkPages(5, 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(() => chunkPages(5, 0)).toThrow();
  });
});

describe("pdf operations", () => {
  it("merges PDFs in order", async () => {
    const merged = await PDFDocument.load(await mergePdfs([await makePdf(2), await makePdf(3, [400, 500])]));
    expect(merged.getPageCount()).toBe(5);
    expect(merged.getPage(4).getWidth()).toBe(400);
  });

  it("reorders, drops and rotates pages", async () => {
    const src = await PDFDocument.create();
    [100, 200, 300].forEach((w) => src.addPage([w, 400]));
    src.getPage(2).setRotation(degrees(90));
    const out = await PDFDocument.load(await composePages(await src.save(), [{ index: 2, rotate: 90 }, { index: 0 }]));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(0).getWidth()).toBe(300);
    expect(out.getPage(0).getRotation().angle).toBe(180);
    expect(out.getPage(1).getWidth()).toBe(100);
  });

  it("splits into several files", async () => {
    const parts = await splitPdf(await makePdf(5), chunkPages(5, 2));
    const counts = await Promise.all(parts.map(async (p) => (await PDFDocument.load(p)).getPageCount()));
    expect(counts).toEqual([2, 2, 1]);
  });

  it("makes one page per image", async () => {
    const out = await PDFDocument.load(await imagesToPdf([{ bytes: PNG, type: "png" }, { bytes: PNG, type: "png" }], { pageSize: "a4", orientation: "auto", margin: 20 }));
    expect(out.getPageCount()).toBe(2);
    expect(Math.round(out.getPage(0).getWidth())).toBe(595);
  });

  it("stamps watermarks and page numbers, also on rotated pages", async () => {
    const src = await PDFDocument.create();
    src.addPage([200, 300]);
    src.addPage([200, 300]).setRotation(degrees(90));
    const bytes = await src.save();
    const marked = await addWatermark(bytes, { text: "DRAFT", fontSize: 40, opacity: 0.2, angle: 45, color: "#ff0000", layout: "tiled" });
    const numbered = await addPageNumbers(marked, { format: "page-n-of-total", position: "bottom-center", start: 1, fontSize: 10, margin: 20, skipFirst: false, color: "#000000" });
    expect((await PDFDocument.load(numbered)).getPageCount()).toBe(2);
    expect(numbered.length).toBeGreaterThan(bytes.length);
  });

  it("refuses watermark text the font can't draw", async () => {
    await expect(addWatermark(await makePdf(1), { text: "வணக்கம்", fontSize: 40, opacity: 0.2, angle: 0, color: "#000000", layout: "center" })).rejects.toThrow(/Latin/);
  });

  it("draws annotations", async () => {
    const out = await drawMarks(await makePdf(1), [
      { type: "rect", page: 0, x: 0.1, y: 0.1, w: 0.5, h: 0.05, color: "#ffeb3b", opacity: 0.4 },
      { type: "path", page: 0, d: "M 100 100 L 200 200 Z", color: "#000000", opacity: 1 },
      { type: "text", page: 0, x: 0.2, y: 0.5, text: "Note", size: 12, color: "#000000" },
    ]);
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });

  it("labels page numbers", () => {
    expect(pageNumberLabel("n", 3, 9)).toBe("3");
    expect(pageNumberLabel("n-of-total", 3, 9)).toBe("3 / 9");
    expect(pageNumberLabel("page-n-of-total", 3, 9)).toBe("Page 3 of 9");
  });

  it("maps path coordinates", () => {
    expect(mapPath("M 1 2 L 3 4 Z", (x, y) => [x * 10, y * 10])).toBe("M 10 20 L 30 40 Z");
  });
});
