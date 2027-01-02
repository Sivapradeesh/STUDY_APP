"use client";

import { Copy, Palette, ScanText, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import type { Box, Stroke } from "./ink";
import {
  clampMove,
  duplicateSelected,
  IDENTITY,
  isUsableLasso,
  recolourSelected,
  removeSelected,
  resizeScale,
  selectionBounds,
  strokesInLasso,
  transformSelected,
  type Transform,
} from "./lasso";
import { fingerDrawsNow, INK_COLORS, useInkSettings } from "./use-ink-settings";

export type InkPreview = { ids: ReadonlySet<string>; t: Transform } | null;

type Gesture =
  | { kind: "lasso"; pointerId: number; points: number[] }
  | { kind: "move" | "resize"; pointerId: number; x: number; y: number; box: Box; t: Transform; moved: boolean }
  | { kind: "pan"; pointerId: number; x: number; y: number };

type Props = {
  pageId: string;
  pageNumber: number;
  strokes: Stroke[];
  /** Displayed page width in CSS pixels. */
  width: number;
  selectedIds: string[] | null;
  onSelect: (pageId: string, ids: string[] | null) => void;
  onCommit: (pageId: string, before: Stroke[], after: Stroke[]) => void;
  onPreview: (preview: InkPreview) => void;
  onConvert: (pageId: string, strokes: Stroke[]) => void;
  onTouchPan: (dx: number, dy: number) => void;
};

const newId = () => crypto.randomUUID().slice(0, 12);
const pct = (value: number, of: number) => `${(value / of) * 100}%`;

/**
 * Sits over a page while the Lasso tool is on. Draw a loop around handwriting
 * to select it; then drag it to move it, drag the corner to resize it, or use
 * the bar above it to turn it into text, recolour, copy or delete it.
 */
export function LassoLayer({ pageId, pageNumber, strokes, width, selectedIds, onSelect, onCommit, onPreview, onConvert, onTouchPan }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [loop, setLoop] = useState<number[] | null>(null);
  const [preview, setPreview] = useState<Transform | null>(null);
  const unitsPerPixel = PAGE_WIDTH / width;

  // Only ids still on the page count (undo can take strokes away).
  const ids = useMemo(() => {
    if (!selectedIds?.length) return null;
    const present = new Set(strokes.map((s) => s.id));
    const kept = selectedIds.filter((id) => present.has(id));
    return kept.length ? new Set(kept) : null;
  }, [selectedIds, strokes]);
  const box = useMemo(() => (ids ? selectionBounds(strokes, ids) : null), [ids, strokes]);

  useEffect(() => {
    onPreview(ids && preview ? { ids, t: preview } : null);
  }, [ids, preview, onPreview]);
  useEffect(() => () => onPreview(null), [onPreview]);

  // Focus the selection so the keyboard works on it straight away.
  useEffect(() => {
    if (ids) root.current?.focus({ preventScroll: true });
  }, [ids]);

  const toPage = (event: { clientX: number; clientY: number }) => {
    const r = root.current!.getBoundingClientRect();
    return { x: ((event.clientX - r.left) / r.width) * PAGE_WIDTH, y: ((event.clientY - r.top) / r.height) * PAGE_HEIGHT };
  };

  function commit(after: Stroke[], nextIds?: string[]) {
    if (after !== strokes) onCommit(pageId, strokes, after);
    if (nextIds) onSelect(pageId, nextIds.length ? nextIds : null);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (gesture.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-lasso-actions]")) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer already ended; the gesture still works without capture.
    }
    event.preventDefault();

    const p = toPage(event);
    const insideBox = box && p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY;
    if (box && target.closest("[data-lasso-handle]")) {
      gesture.current = { kind: "resize", pointerId: event.pointerId, x: event.clientX, y: event.clientY, box, t: IDENTITY, moved: false };
    } else if (box && insideBox) {
      gesture.current = { kind: "move", pointerId: event.pointerId, x: event.clientX, y: event.clientY, box, t: IDENTITY, moved: false };
    } else if (event.pointerType === "touch" && !fingerDrawsNow(useInkSettings.getState())) {
      // Only the pen writes, so a finger scrolls here too.
      gesture.current = { kind: "pan", pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    } else {
      if (ids) onSelect(pageId, null);
      gesture.current = { kind: "lasso", pointerId: event.pointerId, points: [p.x, p.y] };
      setLoop([p.x, p.y]);
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    if (g.kind === "pan") {
      onTouchPan(event.clientX - g.x, event.clientY - g.y);
      g.x = event.clientX;
      g.y = event.clientY;
      return;
    }
    if (g.kind === "lasso") {
      const p = toPage(event);
      const n = g.points.length;
      if (Math.hypot(p.x - g.points[n - 2], p.y - g.points[n - 1]) < 3) return;
      g.points.push(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10);
      setLoop(g.points.slice());
      return;
    }
    if (!g.moved && Math.hypot(event.clientX - g.x, event.clientY - g.y) < 3) return;
    g.moved = true;
    const dx = (event.clientX - g.x) * unitsPerPixel;
    const dy = (event.clientY - g.y) * unitsPerPixel;
    g.t =
      g.kind === "move"
        ? { ...IDENTITY, ...clampMove(g.box, dx, dy) }
        : { dx: 0, dy: 0, scale: resizeScale(g.box, dx, dy), originX: g.box.minX, originY: g.box.minY };
    setPreview(g.t);
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (g.kind === "lasso") {
      setLoop(null);
      if (cancelled || !isUsableLasso(g.points)) return;
      const chosen = strokesInLasso(strokes, g.points);
      if (chosen.length === 0) {
        toast.info("Nothing was selected", { description: "Draw all the way around the writing you want." });
        return;
      }
      onSelect(pageId, chosen);
    } else if (g.kind === "move" || g.kind === "resize") {
      setPreview(null);
      if (!cancelled && g.moved && ids) commit(transformSelected(strokes, ids, g.t));
    }
  }

  function nudge(dx: number, dy: number) {
    if (!ids || !box) return;
    commit(transformSelected(strokes, ids, { ...IDENTITY, ...clampMove(box, dx, dy) }));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!ids) return;
    const step = event.shiftKey ? 20 : 4;
    const keys: Record<string, () => void> = {
      Delete: () => commit(removeSelected(strokes, ids), []),
      Backspace: () => commit(removeSelected(strokes, ids), []),
      Escape: () => onSelect(pageId, null),
      ArrowLeft: () => nudge(-step, 0),
      ArrowRight: () => nudge(step, 0),
      ArrowUp: () => nudge(0, -step),
      ArrowDown: () => nudge(0, step),
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }

  // The box as shown, following a move or resize in progress.
  const shown = useMemo(() => {
    if (!box) return null;
    const t = preview ?? IDENTITY;
    const map = (x: number, y: number) => ({ x: t.originX + (x - t.originX) * t.scale + t.dx, y: t.originY + (y - t.originY) * t.scale + t.dy });
    const a = map(box.minX, box.minY);
    const b = map(box.maxX, box.maxY);
    return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
  }, [box, preview]);

  const count = ids?.size ?? 0;
  const barBelow = !!shown && shown.minY < 110;

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="application"
      aria-roledescription="lasso"
      aria-label={
        count
          ? `Page ${pageNumber}: ${count} stroke${count === 1 ? "" : "s"} selected. Drag to move, arrow keys to nudge, Delete to remove, Escape to deselect.`
          : `Page ${pageNumber}: draw around handwriting to select it.`
      }
      className="absolute inset-0 touch-none outline-none select-none"
      style={{ cursor: "crosshair" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e, false)}
      onPointerCancel={(e) => finish(e, true)}
      onKeyDown={onKeyDown}
    >
      {loop && loop.length >= 4 && (
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`} preserveAspectRatio="none" aria-hidden>
          <polygon
            points={loop.join(" ")}
            className="fill-primary/10 stroke-primary"
            strokeWidth={2}
            strokeDasharray="8 6"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {shown && (
        <>
          <div
            className="border-primary bg-primary/5 absolute cursor-move rounded-sm border-2 border-dashed"
            style={{
              left: pct(shown.minX, PAGE_WIDTH),
              top: pct(shown.minY, PAGE_HEIGHT),
              width: pct(shown.maxX - shown.minX, PAGE_WIDTH),
              height: pct(shown.maxY - shown.minY, PAGE_HEIGHT),
            }}
          >
            <div
              data-lasso-handle
              aria-hidden
              className="border-primary bg-background absolute -right-2.5 -bottom-2.5 size-5 cursor-nwse-resize rounded-full border-2 shadow-sm"
            />
          </div>
          {!preview && (
            <div
              data-lasso-actions
              className={cn("bg-popover text-popover-foreground absolute z-10 flex items-center gap-0.5 rounded-md border p-0.5 shadow-md", barBelow ? "mt-3" : "-translate-y-full -mt-3")}
              style={{ left: pct(Math.max(0, Math.min(shown.minX, PAGE_WIDTH - 240 * unitsPerPixel)), PAGE_WIDTH), top: pct(barBelow ? shown.maxY : shown.minY, PAGE_HEIGHT) }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <Button size="sm" variant="ghost" onClick={() => ids && onConvert(pageId, strokes.filter((s) => ids.has(s.id)))}>
                <ScanText /> To text
              </Button>
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="icon-sm" variant="ghost" aria-label="Change colour" title="Change colour">
                    <Palette />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-2" align="start">
                  <div className="flex gap-1.5" role="group" aria-label="Colour">
                    {INK_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Colour ${c}`}
                        className="focus-visible:ring-ring size-7 rounded-full border focus-visible:ring-2 focus-visible:outline-none"
                        style={{ background: c }}
                        onClick={() => ids && commit(recolourSelected(strokes, ids, c))}
                      />
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Duplicate"
                title="Duplicate"
                onClick={() => {
                  if (!ids) return;
                  const copy = duplicateSelected(strokes, ids, newId);
                  commit(copy.strokes, copy.ids);
                }}
              >
                <Copy />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Delete selection" title="Delete" onClick={() => ids && commit(removeSelected(strokes, ids), [])}>
                <Trash2 />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Deselect" title="Deselect (Esc)" onClick={() => onSelect(pageId, null)}>
                <X />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
