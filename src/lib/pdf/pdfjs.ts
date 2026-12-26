"use client";

import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");

let loader: Promise<PdfJs> | null = null;

/** Loads pdf.js once, with its parser running in a Web Worker off the main thread. */
export function loadPdfJs(): Promise<PdfJs> {
  if (!loader) {
    loader = import("pdfjs-dist").then((pdfjs) => {
      if (!pdfjs.GlobalWorkerOptions.workerPort) {
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
          type: "module",
        });
      }
      return pdfjs;
    });
    loader.catch(() => {
      loader = null;
    });
  }
  return loader;
}

export class PdfOpenError extends Error {}

/** Releases a document and its worker resources. */
export function closePdf(pdf: PDFDocumentProxy | null | undefined) {
  if (pdf) void pdf.loadingTask.destroy().catch(() => undefined);
}

/** Opens a PDF from bytes. The bytes are copied, so the caller's buffer stays usable. */
export async function openPdf(data: ArrayBuffer | Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfJs();
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  try {
    return await pdfjs.getDocument({ data: bytes, password, enableXfa: false }).promise;
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (name === "PasswordException") throw new PdfOpenError("This PDF is protected with a password, so it can't be opened here.");
    if (name === "InvalidPDFException") throw new PdfOpenError("This file isn't a valid PDF, or it is damaged.");
    throw new PdfOpenError("This PDF couldn't be opened.");
  }
}

/** Renders a page onto a canvas at the given scale (CSS pixels × device pixel ratio). */
export async function renderPage(page: PDFPageProxy, canvas: HTMLCanvasElement, scale: number, rotation = 0) {
  const viewport = page.getViewport({ scale, rotation: (page.rotate + rotation) % 360 });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const task = page.render({ canvas, viewport, background: "#ffffff" });
  await task.promise;
  return { width: viewport.width, height: viewport.height, cancel: () => task.cancel() };
}

/** A page rendered to a JPEG or PNG blob, its longest side at most `maxSide` pixels. */
export async function pageToBlob(
  page: PDFPageProxy,
  { maxSide = 2000, type = "image/png", quality = 0.9, rotation = 0 }: { maxSide?: number; type?: "image/png" | "image/jpeg"; quality?: number; rotation?: number } = {},
): Promise<Blob> {
  const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  const scale = Math.min(4, maxSide / Math.max(base.width, base.height));
  const canvas = document.createElement("canvas");
  await renderPage(page, canvas, scale, rotation);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Your browser couldn't create the image.");
  return blob;
}

/** Text of each page, in reading order as stored in the PDF. */
export async function extractText(
  pdf: PDFDocumentProxy,
  { maxPages = pdf.numPages, maxChars = 400_000, onProgress }: { maxPages?: number; maxChars?: number; onProgress?: (done: number, total: number) => void } = {},
): Promise<{ pages: string[]; text: string; truncated: boolean }> {
  const pages: string[] = [];
  let length = 0;
  const total = Math.min(pdf.numPages, maxPages);
  for (let n = 1; n <= total; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      text += item.str;
      if (item.hasEOL) text += "\n";
      else if (item.str && !item.str.endsWith(" ")) text += " ";
    }
    text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    pages.push(text);
    length += text.length;
    page.cleanup();
    onProgress?.(n, total);
    if (length >= maxChars) break;
  }
  const joined = pages.join("\n\n");
  return { pages, text: joined.slice(0, maxChars), truncated: joined.length > maxChars || total < pdf.numPages };
}
