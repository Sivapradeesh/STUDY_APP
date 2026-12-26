"use client";

import type { Quad, ScanEdits } from "./image-ops";

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./scan.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ id: number; error?: string }>) => {
      const job = pending.get(event.data.id);
      if (!job) return;
      pending.delete(event.data.id);
      if (event.data.error) job.reject(new Error(event.data.error));
      else job.resolve(event.data);
    };
    worker.onerror = () => {
      for (const job of pending.values()) job.reject(new Error("The image processor stopped. Try again."));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

function run<T>(message: Record<string, unknown>, transfer: Transferable[]): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    getWorker().postMessage({ ...message, id }, transfer);
  });
}

/** Decodes an image file into pixels, its longest side at most `maxSide`. */
export async function decodeImage(file: Blob, maxSide: number): Promise<ImageData> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This image couldn't be read. Try a JPG or PNG file.");
  });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  return data;
}

/** Finds the page corners (fractions of the image), or null. */
export async function detectCorners(file: Blob): Promise<Quad | null> {
  const small = await decodeImage(file, 360);
  const result = await run<{ quad: Quad | null }>({ op: "detect", width: small.width, height: small.height, buffer: small.data.buffer }, [small.data.buffer]);
  return result.quad;
}

/** Applies crop, rotation and filters. `source` is consumed (its buffer is transferred). */
export async function processImage(source: ImageData, edits: ScanEdits, maxSide: number): Promise<ImageData> {
  const result = await run<{ width: number; height: number; buffer: ArrayBuffer }>(
    { op: "process", width: source.width, height: source.height, buffer: source.data.buffer, edits, maxSide },
    [source.data.buffer],
  );
  return new ImageData(new Uint8ClampedArray(result.buffer), result.width, result.height);
}

export async function imageDataToBlob(image: ImageData, type: "image/jpeg" | "image/png", quality = 0.82): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Your browser couldn't save the image.");
  return blob;
}
