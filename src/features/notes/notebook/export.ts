"use client";

import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { downloadBlob, safeFileName } from "../export";
import { strokePath, TOOL_ALPHA, type Stroke } from "./ink";
import { loadPictureOrNull, type PageImage } from "./pictures";
import { PAPER, paintPage } from "./render";
import { LINE_GAP } from "./templates";

export type ExportPage = { template: string; strokes: Stroke[]; images: PageImage[] };
/** Pictures that couldn't be loaded are left out; the count lets the caller say so. */
export type ExportResult = { missingPictures: number };

const MAX_PICTURE_SIDE = 2000;

/** Re-encodes a picture as JPEG for the PDF (pdf-lib reads only JPEG and PNG), on paper-coloured background. */
async function pictureAsJpeg(image: HTMLImageElement): Promise<Uint8Array | null> {
  const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

function hexToRgb01(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** A4 PDF with vector ink, so it stays sharp at any zoom and prints cleanly. */
export async function exportNotebookPdf(pages: ExportPage[], title: string): Promise<ExportResult> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  let missingPictures = 0;
  const embedded = new Map<string, Awaited<ReturnType<typeof pdf.embedJpg>> | null>();
  pdf.setTitle(title || "Notebook");
  pdf.setCreator("Pulsera");
  const W = 595.28;
  const H = 841.89;
  const k = W / PAGE_WIDTH;
  const line = rgb(0.62, 0.7, 0.78);

  for (const page of pages) {
    const p = pdf.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.992, 0.988, 0.973) });
    const y = (v: number) => H - v * k;
    const t = page.template;
    if (t === "ruled" || t === "cornell") {
      const left = t === "cornell" ? 340 : 60;
      const bottom = t === "cornell" ? 1440 : PAGE_HEIGHT - 60;
      for (let v = 150; v <= bottom; v += LINE_GAP) p.drawLine({ start: { x: left * k, y: y(v) }, end: { x: (PAGE_WIDTH - 60) * k, y: y(v) }, thickness: 0.5, color: line });
      if (t === "ruled") p.drawLine({ start: { x: 150 * k, y: y(40) }, end: { x: 150 * k, y: y(PAGE_HEIGHT - 40) }, thickness: 0.5, color: rgb(0.9, 0.55, 0.55) });
      if (t === "cornell") {
        p.drawLine({ start: { x: 320 * k, y: y(60) }, end: { x: 320 * k, y: y(1470) }, thickness: 1, color: line });
        p.drawLine({ start: { x: 40 * k, y: y(1470) }, end: { x: (PAGE_WIDTH - 40) * k, y: y(1470) }, thickness: 1, color: line });
      }
    } else if (t === "grid") {
      for (let v = LINE_GAP; v < PAGE_WIDTH; v += LINE_GAP) p.drawLine({ start: { x: v * k, y: 0 }, end: { x: v * k, y: H }, thickness: 0.4, color: line });
      for (let v = LINE_GAP; v < PAGE_HEIGHT; v += LINE_GAP) p.drawLine({ start: { x: 0, y: y(v) }, end: { x: W, y: y(v) }, thickness: 0.4, color: line });
    } else if (t === "dotted") {
      for (let vx = LINE_GAP; vx < PAGE_WIDTH; vx += LINE_GAP)
        for (let vy = LINE_GAP; vy < PAGE_HEIGHT; vy += LINE_GAP) p.drawCircle({ x: vx * k, y: y(vy), size: 0.8, color: line });
    }
    // Pictures go between the paper and the ink, as on screen.
    for (const image of page.images) {
      if (!embedded.has(image.path)) {
        const picture = await loadPictureOrNull(image.path);
        const jpeg = picture ? await pictureAsJpeg(picture) : null;
        embedded.set(image.path, jpeg ? await pdf.embedJpg(jpeg) : null);
      }
      const embed = embedded.get(image.path);
      if (!embed) {
        missingPictures += 1;
        continue;
      }
      p.drawImage(embed, { x: image.x * k, y: H - (image.y + image.h) * k, width: image.w * k, height: image.h * k });
    }
    for (const stroke of page.strokes) {
      const d = strokePath(stroke);
      if (!d) continue;
      const [r, g, b] = hexToRgb01(stroke.c);
      p.drawSvgPath(d, { x: 0, y: H, scale: k, color: rgb(r, g, b), opacity: TOOL_ALPHA[stroke.t], borderWidth: 0 });
    }
  }
  const bytes = await pdf.save();
  downloadBlob(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${safeFileName(title)}.pdf`);
  return { missingPictures };
}

/** One page as a PNG at full page resolution. */
export async function exportPagePng(page: ExportPage, title: string, pageNumber: number): Promise<ExportResult> {
  const loaded = await Promise.all(page.images.map(async (image) => ({ image, picture: await loadPictureOrNull(image.path) })));
  const pictures = loaded.flatMap(({ image, picture }) => (picture ? [{ x: image.x, y: image.y, w: image.w, h: image.h, image: picture }] : []));
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  paintPage(canvas.getContext("2d")!, page.template, page.strokes, 1, pictures);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Your browser couldn't create the image.");
  downloadBlob(blob, `${safeFileName(title)} - page ${pageNumber}.png`);
  return { missingPictures: loaded.length - pictures.length };
}
