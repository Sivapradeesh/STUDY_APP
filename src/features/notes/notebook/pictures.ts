"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import { noteImageUrl } from "@/lib/storage/note-images";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";

/**
 * A picture placed on a handwritten page. Position and size are in page units
 * (1240 × 1754), like ink, so they don't depend on the screen. The file lives in
 * the note's private storage folder.
 */
export type PageImage = { id: string; path: string; x: number; y: number; w: number; h: number };
export type Rect = Pick<PageImage, "x" | "y" | "w" | "h">;

/** Smallest a picture can be resized to, in page units. */
export const MIN_PICTURE_SIZE = 40;
/** How much of a picture must stay on the page when it's dragged. */
const KEEP_VISIBLE = 40;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function isPageImage(value: unknown): value is PageImage {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<PageImage>;
  return typeof v.id === "string" && typeof v.path === "string" && v.path.length > 0 && finite(v.x) && finite(v.y) && finite(v.w) && finite(v.h) && v.w > 0 && v.h > 0;
}

export function parseImages(value: unknown): PageImage[] {
  return Array.isArray(value) ? value.filter(isPageImage) : [];
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Keeps a rectangle at least partly on the page so it can always be grabbed again. */
export function keepOnPage(rect: Rect): Rect {
  const x = Math.min(PAGE_WIDTH - KEEP_VISIBLE, Math.max(KEEP_VISIBLE - rect.w, rect.x));
  const y = Math.min(PAGE_HEIGHT - KEEP_VISIBLE, Math.max(KEEP_VISIBLE - rect.h, rect.y));
  return { x: round(x), y: round(y), w: round(rect.w), h: round(rect.h) };
}

export function movedRect(rect: Rect, dx: number, dy: number): Rect {
  return keepOnPage({ ...rect, x: rect.x + dx, y: rect.y + dy });
}

/** Resizes from the bottom-right corner, keeping the picture's shape. */
export function resizedRect(rect: Rect, dx: number, dy: number): Rect {
  const aspect = rect.h / rect.w;
  const grow = Math.abs(dx) >= Math.abs(dy / aspect) ? dx : dy / aspect;
  const minW = Math.max(MIN_PICTURE_SIZE, MIN_PICTURE_SIZE / aspect);
  const w = Math.min(PAGE_WIDTH * 2, Math.max(minW, rect.w + grow));
  return keepOnPage({ ...rect, w, h: w * aspect });
}

/**
 * Where a new picture goes: centred on `center`, scaled down to fit comfortably
 * on the page (never scaled up past its own size).
 */
export function placePicture(natural: { width: number; height: number }, center: { x: number; y: number }): Rect {
  const width = Math.max(1, natural.width);
  const height = Math.max(1, natural.height);
  const scale = Math.min(1, (PAGE_WIDTH * 0.7) / width, (PAGE_HEIGHT * 0.45) / height);
  const w = Math.max(MIN_PICTURE_SIZE, width * scale);
  const h = Math.max(MIN_PICTURE_SIZE, height * scale);
  const x = Math.min(PAGE_WIDTH - w, Math.max(0, center.x - w / 2));
  const y = Math.min(PAGE_HEIGHT - h, Math.max(0, center.y - h / 2));
  return keepOnPage({ x, y, w, h });
}

// ── Loading ──────────────────────────────────────────────────────────────────
// Pictures are fetched through short-lived signed links (the bucket is private)
// and kept decoded in memory while the notebook is open, so redrawing a page
// never fetches them again.

export type PictureEntry = { status: "loading" } | { status: "ready"; image: HTMLImageElement } | { status: "error" };

const MAX_KEPT = 80;
const entries = new Map<string, PictureEntry>();
const pending = new Map<string, Promise<HTMLImageElement>>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function trim() {
  for (const [path, entry] of entries) {
    if (entries.size <= MAX_KEPT) break;
    if (entry.status === "loading") continue;
    entries.delete(path);
    pending.delete(path);
  }
}

if (typeof window !== "undefined") {
  // Pictures that failed while offline get another try when the connection is back.
  window.addEventListener("online", () => {
    let changed = false;
    for (const [path, entry] of entries) {
      if (entry.status !== "error") continue;
      entries.delete(path);
      pending.delete(path);
      changed = true;
    }
    if (changed) notify();
  });
}

/** Loads a picture from the note's storage folder (once; later calls share the result). */
export function loadPicture(path: string): Promise<HTMLImageElement> {
  const existing = pending.get(path);
  if (existing) return existing;
  const promise = (async () => {
    const image = new Image();
    // Storage allows cross-origin reads, so the canvas stays exportable.
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.src = await noteImageUrl(path);
    await image.decode();
    return image;
  })();
  pending.set(path, promise);
  entries.set(path, { status: "loading" });
  promise.then(
    (image) => {
      if (pending.get(path) !== promise) return;
      entries.set(path, { status: "ready", image });
      notify();
    },
    () => {
      if (pending.get(path) !== promise) return;
      entries.set(path, { status: "error" });
      notify();
    },
  );
  trim();
  notify();
  return promise;
}

/** Loads a picture, or gives null if it can't be loaded (for exports). */
export async function loadPictureOrNull(path: string): Promise<HTMLImageElement | null> {
  try {
    return await loadPicture(path);
  } catch {
    return null;
  }
}

function statusOf(key: string) {
  if (!key) return "";
  return key
    .split("\n")
    .map((path) => entries.get(path)?.status ?? "none")
    .join(",");
}

/**
 * The load state of a page's pictures. Starts loading any that aren't loaded yet
 * while `enabled` (the page is near the screen).
 */
export function usePictures(images: PageImage[], enabled: boolean): Map<string, PictureEntry> {
  const key = enabled ? images.map((i) => i.path).join("\n") : "";
  const status = useSyncExternalStore(
    subscribe,
    () => statusOf(key),
    () => "",
  );

  useEffect(() => {
    if (!key) return;
    for (const path of key.split("\n")) {
      if (!entries.has(path)) void loadPicture(path).catch(() => {});
    }
  }, [key, status]);

  return useMemo(() => {
    const map = new Map<string, PictureEntry>();
    if (!status) return map;
    for (const path of key.split("\n")) {
      const entry = entries.get(path);
      if (entry) map.set(path, entry);
    }
    return map;
  }, [key, status]);
}
