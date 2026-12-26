/**
 * PDF operations that run entirely on the device with pdf-lib. Nothing here
 * touches the network or the DOM, so it also runs in tests.
 */
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export const PAGE_SIZES = {
  a4: [595.28, 841.89],
  letter: [612, 792],
} as const;

export class PdfToolError extends Error {}

async function load(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/encrypt/i.test(message)) throw new PdfToolError("This PDF is protected with a password, so it can't be changed here.");
    throw new PdfToolError("This file isn't a valid PDF, or it is damaged.");
  }
}

async function finish(doc: PDFDocument): Promise<Uint8Array> {
  doc.setProducer("Pulsera");
  doc.setModificationDate(new Date());
  return doc.save({ useObjectStreams: true });
}

export async function pageCountOf(bytes: Uint8Array | ArrayBuffer): Promise<number> {
  return (await load(bytes)).getPageCount();
}

// ── Page lists ────────────────────────────────────────────────────────────────

/**
 * Parses "1-3, 5, 8-" into zero-based page indexes, in the order written,
 * without repeats. "8-" means page 8 to the end.
 */
export function parsePageList(input: string, pageCount: number): number[] {
  const groups = parseRangeGroups(input, pageCount);
  const seen = new Set<number>();
  const result: number[] = [];
  for (const group of groups) {
    for (const index of group) {
      if (!seen.has(index)) {
        seen.add(index);
        result.push(index);
      }
    }
  }
  return result;
}

/** Parses "1-3, 4-6, 7" into groups of zero-based indexes (one group per comma). */
export function parseRangeGroups(input: string, pageCount: number): number[][] {
  const parts = input
    .replace(/\s*[-–]\s*/g, "-")
    .split(/[,;\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new PdfToolError("Enter the pages, for example 1-3, 5.");
  return parts.map((part) => {
    const match = /^(\d+)(?:-(\d*))?$/.exec(part);
    if (!match) throw new PdfToolError(`“${part}” isn't a page or range. Use numbers like 2 or 4-7.`);
    const from = Number(match[1]);
    const to = match[2] === undefined ? from : match[2] === "" ? pageCount : Number(match[2]);
    if (from < 1 || to < 1) throw new PdfToolError("Pages start at 1.");
    if (from > pageCount || to > pageCount) throw new PdfToolError(`This PDF has ${pageCount} ${pageCount === 1 ? "page" : "pages"}.`);
    if (to < from) throw new PdfToolError(`In “${part}” the first page is after the last.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  });
}

/** Groups of `size` consecutive pages: every 2 pages → [[0,1],[2,3],…]. */
export function chunkPages(pageCount: number, size: number): number[][] {
  if (!Number.isInteger(size) || size < 1) throw new PdfToolError("Choose at least 1 page per file.");
  const groups: number[][] = [];
  for (let start = 0; start < pageCount; start += size) {
    groups.push(Array.from({ length: Math.min(size, pageCount - start) }, (_, i) => start + i));
  }
  return groups;
}

// ── Combine and rearrange ─────────────────────────────────────────────────────

/** Joins PDFs in the given order. */
export async function mergePdfs(files: (Uint8Array | ArrayBuffer)[]): Promise<Uint8Array> {
  if (files.length < 2) throw new PdfToolError("Choose at least two PDFs to merge.");
  const out = await PDFDocument.create();
  for (const bytes of files) {
    const src = await load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((page) => out.addPage(page));
  }
  return finish(out);
}

export type PagePick = { index: number; rotate?: number };

/**
 * A new PDF made of chosen pages, in the order given, each optionally turned by
 * a further 90/180/270 degrees. Covers reorder, delete, extract and rotate.
 */
export async function composePages(bytes: Uint8Array | ArrayBuffer, picks: PagePick[]): Promise<Uint8Array> {
  if (picks.length === 0) throw new PdfToolError("Keep at least one page.");
  const src = await load(bytes);
  const count = src.getPageCount();
  if (picks.some((p) => p.index < 0 || p.index >= count)) throw new PdfToolError("A chosen page doesn't exist in this PDF.");
  const out = await PDFDocument.create();
  const pages = await out.copyPages(
    src,
    picks.map((p) => p.index),
  );
  pages.forEach((page, i) => {
    const turn = normaliseRotation(picks[i].rotate ?? 0);
    if (turn) page.setRotation(degrees(normaliseRotation(page.getRotation().angle + turn)));
    out.addPage(page);
  });
  return finish(out);
}

export function normaliseRotation(angle: number): number {
  return ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
}

/** One PDF per group of pages. */
export async function splitPdf(bytes: Uint8Array | ArrayBuffer, groups: number[][]): Promise<Uint8Array[]> {
  if (groups.length === 0) throw new PdfToolError("Choose how to split the PDF.");
  const results: Uint8Array[] = [];
  for (const group of groups) results.push(await composePages(bytes, group.map((index) => ({ index }))));
  return results;
}

/** Re-saves with compressed object streams and without unused objects (keeps text and quality). */
export async function optimisePdf(bytes: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const src = await load(bytes);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((page) => out.addPage(page));
  const title = src.getTitle();
  if (title) out.setTitle(title);
  return finish(out);
}

// ── Images to PDF ─────────────────────────────────────────────────────────────

export type PdfImage = { bytes: Uint8Array | ArrayBuffer; type: "jpeg" | "png" };
export type ImagePageOptions = {
  pageSize: "fit" | "a4" | "letter";
  orientation: "auto" | "portrait" | "landscape";
  /** Margin in points (72 pt = 1 inch) for A4/Letter pages. */
  margin: number;
};

/** One page per image. "fit" makes each page the size of its image. */
export async function imagesToPdf(images: PdfImage[], options: ImagePageOptions): Promise<Uint8Array> {
  if (images.length === 0) throw new PdfToolError("Choose at least one image.");
  const out = await PDFDocument.create();
  for (const image of images) {
    let embedded;
    try {
      embedded = image.type === "png" ? await out.embedPng(image.bytes) : await out.embedJpg(image.bytes);
    } catch {
      throw new PdfToolError("One of the images couldn't be read. Try a different file.");
    }
    const { width, height } = embedded;
    if (options.pageSize === "fit") {
      // Keep pages a sensible physical size: scale so the long side is at most A4 at 150 dpi-ish.
      const scale = Math.min(1, 1240 / Math.max(width, height)) * 0.75;
      const page = out.addPage([width * scale, height * scale]);
      page.drawImage(embedded, { x: 0, y: 0, width: width * scale, height: height * scale });
      continue;
    }
    const [w, h] = PAGE_SIZES[options.pageSize];
    const landscape = options.orientation === "landscape" || (options.orientation === "auto" && width > height);
    const pageW = landscape ? h : w;
    const pageH = landscape ? w : h;
    const margin = Math.max(0, Math.min(options.margin, Math.min(pageW, pageH) / 4));
    const boxW = pageW - margin * 2;
    const boxH = pageH - margin * 2;
    const scale = Math.min(boxW / width, boxH / height);
    const drawW = width * scale;
    const drawH = height * scale;
    const page = out.addPage([pageW, pageH]);
    page.drawImage(embedded, { x: (pageW - drawW) / 2, y: (pageH - drawH) / 2, width: drawW, height: drawH });
  }
  return finish(out);
}

// ── Stamping: watermark and page numbers ──────────────────────────────────────

type Box = { x: number; y: number; width: number; height: number };

/**
 * Pages can be stored rotated. These helpers let us place text by how the page
 * looks on screen: visual coordinates (origin bottom-left of the displayed page)
 * are mapped back into the page's own coordinates, and text is turned to match.
 */
function visualFrame(page: PDFPage) {
  const box: Box = page.getCropBox();
  const rotation = normaliseRotation(page.getRotation().angle);
  const swapped = rotation === 90 || rotation === 270;
  const width = swapped ? box.height : box.width;
  const height = swapped ? box.width : box.height;
  const toPdf = (vx: number, vy: number) => {
    switch (rotation) {
      case 90:
        return { x: box.x + box.width - vy, y: box.y + vx };
      case 180:
        return { x: box.x + box.width - vx, y: box.y + box.height - vy };
      case 270:
        return { x: box.x + vy, y: box.y + box.height - vx };
      default:
        return { x: box.x + vx, y: box.y + vy };
    }
  };
  return { width, height, rotation, toPdf };
}

function encodable(font: PDFFont, text: string) {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

export function hexToRgb(hex: string) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const value = match ? parseInt(match[1], 16) : 0x777777;
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

export type WatermarkOptions = {
  text: string;
  fontSize: number;
  /** 0–1. */
  opacity: number;
  /** Degrees, counter-clockwise as seen on the page. */
  angle: number;
  color: string;
  layout: "center" | "tiled";
  /** Zero-based pages to stamp; all when omitted. */
  pages?: number[];
};

export async function addWatermark(bytes: Uint8Array | ArrayBuffer, options: WatermarkOptions): Promise<Uint8Array> {
  const text = options.text.trim();
  if (!text) throw new PdfToolError("Enter the watermark text.");
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  if (!encodable(font, text)) {
    throw new PdfToolError("The watermark can use Latin letters, numbers and common symbols. Other scripts aren't supported in this font.");
  }
  const color = hexToRgb(options.color);
  const targets = new Set(options.pages ?? doc.getPageIndices());
  doc.getPages().forEach((page, index) => {
    if (!targets.has(index)) return;
    const frame = visualFrame(page);
    const size = Math.max(6, Math.min(200, options.fontSize));
    const textWidth = font.widthOfTextAtSize(text, size);
    const rad = (options.angle * Math.PI) / 180;
    // Start point so the text's centre lands on (cx, cy) after rotation.
    const stamp = (cx: number, cy: number) => {
      const vx = cx - (Math.cos(rad) * textWidth) / 2 + (Math.sin(rad) * size) / 3;
      const vy = cy - (Math.sin(rad) * textWidth) / 2 - (Math.cos(rad) * size) / 3;
      const at = frame.toPdf(vx, vy);
      page.drawText(text, { x: at.x, y: at.y, size, font, color, opacity: options.opacity, rotate: degrees(options.angle + frame.rotation) });
    };
    if (options.layout === "center") {
      stamp(frame.width / 2, frame.height / 2);
    } else {
      const stepX = textWidth * 0.9 + size * 3;
      const stepY = size * 5;
      for (let y = stepY / 2; y < frame.height + stepY; y += stepY) {
        const offset = (Math.round(y / stepY) % 2) * (stepX / 2);
        for (let x = -stepX / 2 + offset; x < frame.width + stepX; x += stepX) stamp(x, y);
      }
    }
  });
  return finish(doc);
}

export type PageNumberFormat = "n" | "page-n" | "n-of-total" | "page-n-of-total";
export type PageNumberPosition = "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";

export function pageNumberLabel(format: PageNumberFormat, n: number, total: number): string {
  switch (format) {
    case "page-n":
      return `Page ${n}`;
    case "n-of-total":
      return `${n} / ${total}`;
    case "page-n-of-total":
      return `Page ${n} of ${total}`;
    default:
      return String(n);
  }
}

export type PageNumberOptions = {
  format: PageNumberFormat;
  position: PageNumberPosition;
  /** Number shown on the first numbered page. */
  start: number;
  fontSize: number;
  /** Distance from the edge, in points. */
  margin: number;
  /** Leave the first page (a cover) unnumbered. */
  skipFirst: boolean;
  color: string;
};

export async function addPageNumbers(bytes: Uint8Array | ArrayBuffer, options: PageNumberOptions): Promise<Uint8Array> {
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const color = hexToRgb(options.color);
  const pages = doc.getPages();
  const numbered = options.skipFirst ? pages.length - 1 : pages.length;
  const startAt = Number.isFinite(options.start) ? Math.trunc(options.start) : 1;
  const total = startAt + numbered - 1;
  const size = Math.max(6, Math.min(48, options.fontSize));
  pages.forEach((page, index) => {
    if (options.skipFirst && index === 0) return;
    const n = startAt + index - (options.skipFirst ? 1 : 0);
    const label = pageNumberLabel(options.format, n, total);
    const frame = visualFrame(page);
    const width = font.widthOfTextAtSize(label, size);
    const margin = Math.max(4, options.margin);
    const [vertical, horizontal] = options.position.split("-") as ["top" | "bottom", "left" | "center" | "right"];
    const vx = horizontal === "left" ? margin : horizontal === "right" ? frame.width - margin - width : (frame.width - width) / 2;
    const vy = vertical === "top" ? frame.height - margin - size * 0.8 : margin;
    const at = frame.toPdf(vx, vy);
    page.drawText(label, { x: at.x, y: at.y, size, font, color, rotate: degrees(frame.rotation) });
  });
  return finish(doc);
}

// ── Annotations (drawn onto the pages) ────────────────────────────────────────

export type PdfMark =
  | { type: "rect"; page: number; x: number; y: number; w: number; h: number; color: string; opacity: number }
  | { type: "path"; page: number; d: string; color: string; opacity: number }
  | { type: "text"; page: number; x: number; y: number; text: string; size: number; color: string };

/**
 * Draws highlights, ink and text notes onto a copy of the PDF. Coordinates are
 * fractions (0–1) of the displayed page, origin top-left, so they don't depend
 * on zoom. Paths are SVG path data in the same 0–1000 space per axis.
 */
export async function drawMarks(bytes: Uint8Array | ArrayBuffer, marks: PdfMark[]): Promise<Uint8Array> {
  const doc = await load(bytes);
  const pages = doc.getPages();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const mark of marks) {
    const page = pages[mark.page];
    if (!page) continue;
    const frame = visualFrame(page);
    const color = hexToRgb(mark.color);
    if (mark.type === "rect") {
      // Draw as a polygon through the mapped corners so rotated pages work too.
      const corners = [
        [mark.x, mark.y],
        [mark.x + mark.w, mark.y],
        [mark.x + mark.w, mark.y + mark.h],
        [mark.x, mark.y + mark.h],
      ].map(([fx, fy]) => frame.toPdf(fx * frame.width, (1 - fy) * frame.height));
      const d = corners.map((c, i) => `${i ? "L" : "M"}${c.x} ${-c.y}`).join(" ") + " Z";
      page.drawSvgPath(d, { x: 0, y: 0, color, opacity: mark.opacity, borderWidth: 0 });
    } else if (mark.type === "path") {
      // Path data is in 0–1000 visual space; map every coordinate pair.
      const d = mapPath(mark.d, (px, py) => {
        const p = frame.toPdf((px / 1000) * frame.width, (1 - py / 1000) * frame.height);
        return [p.x, -p.y];
      });
      page.drawSvgPath(d, { x: 0, y: 0, color, opacity: mark.opacity, borderWidth: 0 });
    } else {
      const size = Math.max(6, Math.min(72, mark.size));
      const lines = mark.text.split("\n");
      const safe = lines.map((line) => (encodable(font, line) ? line : line.replace(/[^\x20-\x7e]/g, "?")));
      safe.forEach((line, i) => {
        const at = frame.toPdf(mark.x * frame.width, (1 - mark.y) * frame.height - size * (i + 1) * 1.2);
        page.drawText(line, { x: at.x, y: at.y, size, font, color, rotate: degrees(frame.rotation) });
      });
    }
  }
  return finish(doc);
}

/** Applies `fn` to every absolute coordinate pair of an M/L/Q/C/Z path. */
export function mapPath(d: string, fn: (x: number, y: number) => [number, number]): string {
  const tokens = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const out: string[] = [];
  let pending: number[] = [];
  for (const token of tokens) {
    if (/^[MLQCZ]$/i.test(token)) {
      out.push(token.toUpperCase());
      pending = [];
      continue;
    }
    pending.push(Number(token));
    if (pending.length === 2) {
      const [x, y] = fn(pending[0], pending[1]);
      out.push(`${round(x)} ${round(y)}`);
      pending = [];
    }
  }
  return out.join(" ");
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}
