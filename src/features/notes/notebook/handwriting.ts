"use client";

import type { JSONContent } from "@tiptap/react";

import { boundsOf, type Box, type Stroke } from "./ink";
import { drawStroke } from "./render";

/**
 * Handwriting to text. The selected ink is drawn as a clean picture (black on
 * white, no paper lines, pictures or highlighter), which is what both readers
 * see: the AI reader on the server, or the text reader on this device.
 */

export type HandwritingEngine = "ai" | "device";

/** Strokes worth reading: highlighter marks sit over words, so they're left out (unless that's all there is). */
export function readableStrokes(strokes: Stroke[]): Stroke[] {
  const ink = strokes.filter((s) => s.t !== "highlighter" && s.p.length >= 3);
  return ink.length > 0 ? ink : strokes.filter((s) => s.p.length >= 3);
}

export function inkBounds(strokes: Stroke[]): Box | null {
  let box: Box | null = null;
  for (const s of strokes) {
    const b = boundsOf(s);
    box = box ? { minX: Math.min(box.minX, b.minX), minY: Math.min(box.minY, b.minY), maxX: Math.max(box.maxX, b.maxX), maxY: Math.max(box.maxY, b.maxY) } : b;
  }
  return box;
}

const PADDING = 32;
const MAX_SIDE = 2000;
/** Text readers work best on letters about this tall, in pixels. */
const LETTER_PX = 44;
/** Thinnest line drawn, in pixels: faint strokes are hard to read. */
const MIN_LINE_PX = 3.5;

/**
 * Roughly how tall the letters are, in page units: the middle height of the
 * strokes (a printed letter is a few strokes of about its height; joined-up
 * words are strokes of about their letters' height with ascenders).
 */
export function letterHeight(strokes: Stroke[]): number | null {
  const heights: number[] = [];
  for (const s of strokes) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 1; i < s.p.length; i += 3) {
      minY = Math.min(minY, s.p[i]);
      maxY = Math.max(maxY, s.p[i]);
    }
    if (maxY - minY > 6) heights.push(maxY - minY);
  }
  if (heights.length === 0) return null;
  heights.sort((a, b) => a - b);
  return heights[Math.floor(heights.length / 2)];
}

/**
 * The size of the picture for an ink box, in pixels, and the scale from page
 * units. With a letter height, letters come out about LETTER_PX tall.
 */
export function imageSize(box: Box, letter: number | null = null): { width: number; height: number; scale: number } {
  const w = box.maxX - box.minX + PADDING * 2;
  const h = box.maxY - box.minY + PADDING * 2;
  const wanted = letter ? Math.min(3, Math.max(0.25, LETTER_PX / letter)) : 1.5;
  const scale = Math.min(wanted, MAX_SIDE / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
}

/** Draws the strokes, cropped to the ink, as dark ink on white, letters sized for reading. */
export function renderInk(strokes: Stroke[]): HTMLCanvasElement | null {
  const ink = readableStrokes(strokes);
  const box = inkBounds(ink);
  if (!box) return null;
  const { width, height, scale } = imageSize(box, letterHeight(ink));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(scale, 0, 0, scale, (PADDING - box.minX) * scale, (PADDING - box.minY) * scale);
  // Every stroke as a solid dark pen line, so coloured, pencil or thin writing reads as clearly as black ink.
  const minSize = MIN_LINE_PX / scale;
  for (const s of ink) drawStroke(ctx, { ...s, t: "pen", c: "#111111", s: Math.max(s.s, minSize) });
  return canvas;
}

const MAX_UPLOAD = 2_900_000;

/** The picture as a data URL small enough for the server (PNG, or JPEG if the PNG is too big). */
export function inkDataUrl(canvas: HTMLCanvasElement): string | null {
  const png = canvas.toDataURL("image/png");
  if (png.length * 0.75 < MAX_UPLOAD) return png;
  const jpeg = canvas.toDataURL("image/jpeg", 0.85);
  return jpeg.length * 0.75 < MAX_UPLOAD ? jpeg : null;
}

export class HandwritingError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function readWithAi(canvas: HTMLCanvasElement, signal?: AbortSignal): Promise<string> {
  const image = inkDataUrl(canvas);
  if (!image) throw new HandwritingError("There's too much handwriting to read at once. Select less and try again.");
  const response = await fetch("/api/handwriting", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image }),
    signal,
  });
  const body = (await response.json().catch(() => null)) as { text?: string; error?: string; code?: string } | null;
  if (!response.ok || typeof body?.text !== "string") {
    throw new HandwritingError(body?.error ?? "The handwriting couldn't be read. Try again.", body?.code);
  }
  return body.text;
}

async function readOnDevice(canvas: HTMLCanvasElement, onProgress?: (label: string) => void): Promise<string> {
  const { recogniseImage } = await import("@/lib/ocr/ocr");
  const { text } = await recogniseImage(canvas, (p) => onProgress?.(p.status));
  if (!text.trim()) throw new HandwritingError("No writing could be read in the selection. Neat, separate letters read best on this device.");
  return text;
}

/** Reads the strokes with the chosen engine. */
export async function recogniseHandwriting(
  strokes: Stroke[],
  engine: HandwritingEngine,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (label: string) => void } = {},
): Promise<string> {
  const canvas = renderInk(strokes);
  if (!canvas) throw new HandwritingError("There's no handwriting to read. Write something first, or select some writing with the lasso.");
  return engine === "ai" ? readWithAi(canvas, signal) : readOnDevice(canvas, onProgress);
}

/** Plain text as a typed note: one paragraph per line. */
export function textToDoc(text: string): JSONContent {
  const lines = text.replace(/\r/g, "").split("\n");
  return {
    type: "doc",
    content: lines.map((line) => (line.trim() ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" })),
  };
}
