import { getStroke, type StrokeOptions } from "perfect-freehand";

/**
 * Handwriting data. Points are stored flat as [x, y, pressure, x, y, pressure, …]
 * in page coordinates (1240 × 1754), rounded to keep pages small.
 */
export type InkTool = "pen" | "pencil" | "highlighter";
export type Stroke = { id: string; t: InkTool; c: string; s: number; p: number[] };

export function isStroke(value: unknown): value is Stroke {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<Stroke>;
  return typeof v.id === "string" && typeof v.c === "string" && typeof v.s === "number" && Array.isArray(v.p) && (v.t === "pen" || v.t === "pencil" || v.t === "highlighter");
}

export function parseStrokes(value: unknown): Stroke[] {
  return Array.isArray(value) ? value.filter(isStroke) : [];
}

export function roundPoint(x: number, y: number, pressure: number): [number, number, number] {
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(pressure * 100) / 100];
}

export function pointsOf(stroke: Pick<Stroke, "p">): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i + 2 < stroke.p.length; i += 3) out.push([stroke.p[i], stroke.p[i + 1], stroke.p[i + 2]]);
  return out;
}

/** perfect-freehand settings per tool. `realPressure` is true for pens with pressure data. */
export function strokeOptions(tool: InkTool, size: number, realPressure: boolean): StrokeOptions {
  if (tool === "highlighter") {
    return { size: size * 4, thinning: 0, smoothing: 0.5, streamline: 0.5, simulatePressure: false, start: { cap: false }, end: { cap: false } };
  }
  if (tool === "pencil") {
    return { size: size * 0.9, thinning: realPressure ? 0.45 : 0.25, smoothing: 0.35, streamline: 0.35, simulatePressure: !realPressure };
  }
  return { size, thinning: realPressure ? 0.6 : 0.5, smoothing: 0.5, streamline: 0.5, simulatePressure: !realPressure, start: { taper: 0 }, end: { taper: 0 } };
}

/** A stroke has real pressure if its pressures vary (mouse and finger report a constant). */
export function hasRealPressure(stroke: Pick<Stroke, "p">) {
  let first: number | null = null;
  for (let i = 2; i < stroke.p.length; i += 3) {
    if (first === null) first = stroke.p[i];
    else if (Math.abs(stroke.p[i] - first) > 0.01) return true;
  }
  return false;
}

export function outlineOf(stroke: Stroke, last = true): number[][] {
  return getStroke(pointsOf(stroke), { ...strokeOptions(stroke.t, stroke.s, hasRealPressure(stroke)), last });
}

/** SVG path data for a filled outline (used by canvas Path2D and the PDF export). */
export function pathFromOutline(outline: number[][]): string {
  if (outline.length === 0) return "";
  if (outline.length < 3) {
    const [x, y] = outline[0];
    return `M ${x.toFixed(1)} ${y.toFixed(1)} h 0.1 Z`;
  }
  const avg = (a: number, b: number) => ((a + b) / 2).toFixed(1);
  let d = `M ${outline[0][0].toFixed(1)} ${outline[0][1].toFixed(1)} Q`;
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    d += ` ${x0.toFixed(1)} ${y0.toFixed(1)} ${avg(x0, x1)} ${avg(y0, y1)}`;
  }
  return `${d} Z`;
}

export function strokePath(stroke: Stroke): string {
  return pathFromOutline(outlineOf(stroke));
}

export const TOOL_ALPHA: Record<InkTool, number> = { pen: 1, pencil: 0.82, highlighter: 0.35 };

// ── Geometry ─────────────────────────────────────────────────────────────────
export type Box = { minX: number; minY: number; maxX: number; maxY: number };

export function boundsOf(stroke: Stroke): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < stroke.p.length; i += 3) {
    minX = Math.min(minX, stroke.p[i]);
    maxX = Math.max(maxX, stroke.p[i]);
    minY = Math.min(minY, stroke.p[i + 1]);
    maxY = Math.max(maxY, stroke.p[i + 1]);
  }
  const pad = stroke.t === "highlighter" ? stroke.s * 2 : stroke.s;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** True if the eraser circle at (x, y) touches the stroke. */
export function strokeHit(stroke: Stroke, x: number, y: number, radius: number): boolean {
  const b = boundsOf(stroke);
  if (x < b.minX - radius || x > b.maxX + radius || y < b.minY - radius || y > b.maxY + radius) return false;
  const reach = radius + (stroke.t === "highlighter" ? stroke.s * 2 : stroke.s / 2);
  const p = stroke.p;
  if (p.length <= 3) return Math.hypot(p[0] - x, p[1] - y) <= reach;
  for (let i = 0; i + 5 < p.length; i += 3) {
    if (distToSegment(x, y, p[i], p[i + 1], p[i + 3], p[i + 4]) <= reach) return true;
  }
  return false;
}

/** Stroke eraser: removes every stroke the eraser touches. */
export function eraseWhole(strokes: Stroke[], x: number, y: number, radius: number): Stroke[] {
  const kept = strokes.filter((s) => !strokeHit(s, x, y, radius));
  return kept.length === strokes.length ? strokes : kept;
}

/** Area eraser: removes only the touched parts, splitting strokes where needed. */
export function eraseArea(strokes: Stroke[], x: number, y: number, radius: number, newId: () => string): Stroke[] {
  let changed = false;
  const out: Stroke[] = [];
  for (const stroke of strokes) {
    if (!strokeHit(stroke, x, y, radius)) {
      out.push(stroke);
      continue;
    }
    changed = true;
    const reach = radius + stroke.s / 2;
    let current: number[] = [];
    const flush = () => {
      if (current.length >= 6) out.push({ ...stroke, id: newId(), p: current });
      current = [];
    };
    for (let i = 0; i + 2 < stroke.p.length; i += 3) {
      const inside = Math.hypot(stroke.p[i] - x, stroke.p[i + 1] - y) <= reach;
      if (inside) flush();
      else current.push(stroke.p[i], stroke.p[i + 1], stroke.p[i + 2]);
    }
    flush();
  }
  return changed ? out : strokes;
}
