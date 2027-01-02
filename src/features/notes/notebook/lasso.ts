import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { boundsOf, type Box, type Stroke } from "./ink";

/**
 * Lasso selection of handwriting. All coordinates are page units (1240 × 1754).
 * A lasso is the loop the student draws, as [x, y, x, y, …].
 */

/** Even-odd test: is (x, y) inside the polygon? */
export function pointInPolygon(x: number, y: number, polygon: number[]): boolean {
  let inside = false;
  const n = polygon.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[i * 2];
    const yi = polygon[i * 2 + 1];
    const xj = polygon[j * 2];
    const yj = polygon[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A loop this small is a tap, not a lasso. */
export function isUsableLasso(polygon: number[]): boolean {
  if (polygon.length < 6) return false;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < polygon.length; i += 2) {
    minX = Math.min(minX, polygon[i]);
    maxX = Math.max(maxX, polygon[i]);
    minY = Math.min(minY, polygon[i + 1]);
    maxY = Math.max(maxY, polygon[i + 1]);
  }
  return maxX - minX > 8 && maxY - minY > 8;
}

/**
 * The strokes the lasso takes: those with most of their points inside the loop,
 * so a line the loop only clips stays behind. Dots (one or two points) count if
 * any point is inside.
 */
export function strokesInLasso(strokes: Stroke[], polygon: number[]): string[] {
  if (!isUsableLasso(polygon)) return [];
  const ids: string[] = [];
  for (const stroke of strokes) {
    const total = Math.floor(stroke.p.length / 3);
    if (total === 0) continue;
    let inside = 0;
    for (let i = 0; i + 1 < stroke.p.length; i += 3) if (pointInPolygon(stroke.p[i], stroke.p[i + 1], polygon)) inside++;
    if (total <= 2 ? inside > 0 : inside / total >= 0.6) ids.push(stroke.id);
  }
  return ids;
}

/** The box around the chosen strokes, or null when there are none. */
export function selectionBounds(strokes: Stroke[], ids: ReadonlySet<string>): Box | null {
  let box: Box | null = null;
  for (const stroke of strokes) {
    if (!ids.has(stroke.id) || stroke.p.length < 3) continue;
    const b = boundsOf(stroke);
    box = box
      ? { minX: Math.min(box.minX, b.minX), minY: Math.min(box.minY, b.minY), maxX: Math.max(box.maxX, b.maxX), maxY: Math.max(box.maxY, b.maxY) }
      : b;
  }
  return box;
}

/** A move and a uniform resize about `origin` (the box's top-left corner while resizing). */
export type Transform = { dx: number; dy: number; scale: number; originX: number; originY: number };
export const IDENTITY: Transform = { dx: 0, dy: 0, scale: 1, originX: 0, originY: 0 };

export const MIN_SCALE = 0.2;
export const MAX_SCALE = 5;

const round1 = (v: number) => Math.round(v * 10) / 10;

export function transformStroke(stroke: Stroke, t: Transform): Stroke {
  const p = stroke.p.slice();
  for (let i = 0; i + 1 < p.length; i += 3) {
    p[i] = round1(t.originX + (p[i] - t.originX) * t.scale + t.dx);
    p[i + 1] = round1(t.originY + (p[i + 1] - t.originY) * t.scale + t.dy);
  }
  const size = Math.max(0.5, Math.min(80, Math.round(stroke.s * t.scale * 10) / 10));
  return { ...stroke, s: size, p };
}

/** Applies the transform to the chosen strokes only. Other strokes are kept as they are (same objects). */
export function transformSelected(strokes: Stroke[], ids: ReadonlySet<string>, t: Transform): Stroke[] {
  if (t.dx === 0 && t.dy === 0 && t.scale === 1) return strokes;
  return strokes.map((s) => (ids.has(s.id) ? transformStroke(s, t) : s));
}

/**
 * Keeps a moved box on the page: the move is shortened so the box doesn't go past
 * an edge (a box bigger than the page is pinned to the top-left).
 */
export function clampMove(box: Box, dx: number, dy: number): { dx: number; dy: number } {
  const clamp = (d: number, min: number, max: number, limit: number) => {
    if (max - min >= limit) return -min;
    return Math.min(limit - max, Math.max(-min, d));
  };
  return { dx: clamp(dx, box.minX, box.maxX, PAGE_WIDTH), dy: clamp(dy, box.minY, box.maxY, PAGE_HEIGHT) };
}

/** The scale for dragging the box's bottom-right corner by (dx, dy), kept in range and on the page. */
export function resizeScale(box: Box, dx: number, dy: number): number {
  const w = Math.max(1, box.maxX - box.minX);
  const h = Math.max(1, box.maxY - box.minY);
  const wanted = Math.max((w + dx) / w, (h + dy) / h);
  const fit = Math.min((PAGE_WIDTH - box.minX) / w, (PAGE_HEIGHT - box.minY) / h);
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, fit, wanted));
}

export function removeSelected(strokes: Stroke[], ids: ReadonlySet<string>): Stroke[] {
  return strokes.filter((s) => !ids.has(s.id));
}

/** Copies of the chosen strokes, moved down and right, with new ids. Returns the new page and the copies' ids. */
export function duplicateSelected(strokes: Stroke[], ids: ReadonlySet<string>, newId: () => string, offset = 32): { strokes: Stroke[]; ids: string[] } {
  const chosen = strokes.filter((s) => ids.has(s.id));
  const box = selectionBounds(strokes, ids);
  if (!box || chosen.length === 0) return { strokes, ids: [] };
  const move = clampMove(box, offset, offset);
  const copies = chosen.map((s) => ({ ...transformStroke(s, { ...IDENTITY, ...move }), id: newId() }));
  return { strokes: [...strokes, ...copies], ids: copies.map((c) => c.id) };
}

export function recolourSelected(strokes: Stroke[], ids: ReadonlySet<string>, colour: string): Stroke[] {
  return strokes.map((s) => (ids.has(s.id) && s.c !== colour ? { ...s, c: colour } : s));
}
