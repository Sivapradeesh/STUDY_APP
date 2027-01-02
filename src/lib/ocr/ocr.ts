"use client";

import type { Worker } from "tesseract.js";

/**
 * Text recognition (OCR) on the device with tesseract.js. The engine and the
 * English model are served from this site (public/ocr, copied at build time),
 * so images never leave the browser. The model (about 3 MB) is downloaded the
 * first time and then kept in the browser's storage.
 */

export type OcrProgress = { status: string; progress: number };
type Listener = (progress: OcrProgress) => void;

let workerPromise: Promise<Worker> | null = null;
let listener: Listener | null = null;
let queue: Promise<unknown> = Promise.resolve();

const STATUS: Record<string, string> = {
  "loading tesseract core": "Loading the text reader…",
  "initializing tesseract": "Starting the text reader…",
  "loading language traineddata": "Loading the English model…",
  "initializing api": "Starting the text reader…",
  "recognizing text": "Reading text…",
};

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import("tesseract.js");
      const base = `${window.location.origin}/ocr`;
      return createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => listener?.({ status: STATUS[m.status] ?? "Reading text…", progress: m.progress }),
        errorHandler: () => undefined,
      });
    })().catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

export class OcrError extends Error {}

/** Reads the text in one image. Jobs run one at a time on a single shared worker. */
export function recogniseImage(image: Blob | HTMLCanvasElement, onProgress?: Listener): Promise<{ text: string; confidence: number }> {
  const job = queue.then(async () => {
    listener = onProgress ?? null;
    try {
      const worker = await getWorker();
      const { data } = await worker.recognize(image);
      return { text: tidy(data.text), confidence: data.confidence };
    } catch (error) {
      throw new OcrError(error instanceof Error && /network|fetch/i.test(error.message) ? "The text reader couldn't be downloaded. Check your connection and try again." : "The text couldn't be read from this file.");
    } finally {
      listener = null;
    }
  });
  queue = job.catch(() => undefined);
  return job;
}

/** Frees the worker's memory (tens of MB) when OCR is no longer needed. */
export async function stopOcr() {
  const pending = workerPromise;
  workerPromise = null;
  if (pending) await (await pending.catch(() => null))?.terminate();
}

/** Joins hyphenated line breaks and trims the blank lines OCR leaves behind. */
export function tidy(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/(\w)-\n(\w)/g, "$1$2")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Recognised text of several pages, labelled so a reader can find each page. */
export function joinPages(pages: string[]): string {
  if (pages.length === 1) return pages[0];
  return pages
    .map((text, i) => (text ? `— Page ${i + 1} —\n${text}` : ""))
    .filter(Boolean)
    .join("\n\n");
}

/** OCR for every page of a scanned PDF (pages are drawn at print-like resolution first). */
export async function recognisePdf(
  blob: Blob,
  { maxPages = 60, onProgress }: { maxPages?: number; onProgress?: (page: number, pages: number, progress: OcrProgress) => void } = {},
): Promise<{ text: string; pages: number; truncated: boolean }> {
  const { openPdf, pageToBlob, closePdf } = await import("@/lib/pdf/pdfjs");
  const pdf = await openPdf(await blob.arrayBuffer());
  try {
    const total = Math.min(pdf.numPages, maxPages);
    const texts: string[] = [];
    for (let n = 1; n <= total; n++) {
      const page = await pdf.getPage(n);
      const image = await pageToBlob(page, { maxSide: 2400, type: "image/png" });
      page.cleanup();
      const { text } = await recogniseImage(image, (p) => onProgress?.(n, total, p));
      texts.push(text);
    }
    return { text: joinPages(texts), pages: total, truncated: total < pdf.numPages };
  } finally {
    closePdf(pdf);
  }
}
