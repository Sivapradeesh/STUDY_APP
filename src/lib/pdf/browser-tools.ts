"use client";

import { PDFDocument } from "pdf-lib";

import { closePdf, openPdf, pageToBlob } from "./pdfjs";
import { PdfToolError, type PdfImage } from "./tools";

export type Progress = (done: number, total: number) => void;

/**
 * Prepares a photo for a PDF: pdf-lib embeds only JPEG and PNG, so WebP (and very
 * large photos) are re-encoded as JPEG with the long side at most `maxSide`.
 */
export async function prepareImage(file: Blob, { maxSide = 2480, quality = 0.85 } = {}): Promise<PdfImage & { width: number; height: number }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new PdfToolError("One of the images couldn't be read. Try a JPG or PNG file.");
  });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const keep = scale === 1 && (file.type === "image/jpeg" || file.type === "image/png");
  if (keep) {
    const result = { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type === "image/png" ? ("png" as const) : ("jpeg" as const), width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return result;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  const size = { width: canvas.width, height: canvas.height };
  canvas.width = canvas.height = 0;
  if (!blob) throw new PdfToolError("Your browser couldn't process an image.");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: "jpeg", ...size };
}

export type StrongCompression = { quality: number; maxSide: number };

export const COMPRESSION_LEVELS = {
  balanced: { quality: 0.72, maxSide: 1800, label: "Balanced", hint: "Good for reading on screen and printing" },
  small: { quality: 0.55, maxSide: 1400, label: "Smallest", hint: "Good for sharing; fine print may blur" },
} as const;

/**
 * Turns every page into a JPEG and rebuilds the PDF. Works well for scans and
 * image-heavy files; text becomes part of the picture (no longer selectable).
 */
export async function rasterisePdf(bytes: Uint8Array, level: StrongCompression, onProgress?: Progress): Promise<Uint8Array> {
  const pdf = await openPdf(bytes);
  try {
    const out = await PDFDocument.create();
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const blob = await pageToBlob(page, { maxSide: level.maxSide, type: "image/jpeg", quality: level.quality });
      const image = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const target = out.addPage([viewport.width, viewport.height]);
      target.drawImage(image, { x: 0, y: 0, width: viewport.width, height: viewport.height });
      page.cleanup();
      onProgress?.(n, pdf.numPages);
    }
    out.setProducer("Pulsera");
    return await out.save({ useObjectStreams: true });
  } finally {
    closePdf(pdf);
  }
}

/** One image per chosen page (zero-based indexes; all when omitted). */
export async function pdfToImages(
  bytes: Uint8Array,
  { type, maxSide, pages }: { type: "image/png" | "image/jpeg"; maxSide: number; pages?: number[] },
  onProgress?: Progress,
): Promise<{ page: number; blob: Blob }[]> {
  const pdf = await openPdf(bytes);
  try {
    const list = pages ?? Array.from({ length: pdf.numPages }, (_, i) => i);
    const results: { page: number; blob: Blob }[] = [];
    for (let i = 0; i < list.length; i++) {
      const page = await pdf.getPage(list[i] + 1);
      results.push({ page: list[i] + 1, blob: await pageToBlob(page, { maxSide, type, quality: 0.9 }) });
      page.cleanup();
      onProgress?.(i + 1, list.length);
    }
    return results;
  } finally {
    closePdf(pdf);
  }
}

/** Zips several outputs for a single download. */
export async function zipFiles(files: { name: string; data: Blob | Uint8Array }[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const used = new Set<string>();
  for (const file of files) {
    let name = file.name;
    for (let i = 2; used.has(name); i++) name = file.name.replace(/(\.[a-z0-9]+)?$/i, ` (${i})$1`);
    used.add(name);
    zip.file(name, file.data);
  }
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}
