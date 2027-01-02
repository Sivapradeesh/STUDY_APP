"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { eraseArea, eraseWhole, roundPoint, type Stroke } from "./ink";
import { transformSelected } from "./lasso";
import { LassoLayer, type InkPreview } from "./lasso-layer";
import { PictureLayer, type PictureDrag } from "./picture-layer";
import { usePictures, type PageImage, type PictureEntry } from "./pictures";
import { drawStroke, paintPage, type PaintPicture } from "./render";
import { fingerDrawsNow, useInkSettings } from "./use-ink-settings";

export type PageView = { id: string; number: number; template: string; strokes: Stroke[]; images: PageImage[] };

const MAX_PIXEL_WIDTH = 2480;
const newId = () => crypto.randomUUID().slice(0, 12);
const subscribeNothing = () => () => {};

type Props = {
  page: PageView;
  width: number;
  editable: boolean;
  /** The selected picture on this page (Select tool), if any. */
  selectedImageId: string | null;
  /** The handwriting selected with the lasso on this page, if any. */
  selectedStrokeIds: string[] | null;
  onSelectStrokes: (pageId: string, ids: string[] | null) => void;
  onConvert: (pageId: string, strokes: Stroke[]) => void;
  onCommit: (pageId: string, before: Stroke[], after: Stroke[]) => void;
  onImagesChange: (pageId: string, before: PageImage[], after: PageImage[]) => void;
  onSelectImage: (pageId: string, imageId: string | null) => void;
  onTouchPan: (dx: number, dy: number) => void;
  onPinch: (factor: number, done: boolean) => void;
};

/**
 * One handwritten page: a canvas with paper, pictures and finished ink, and an
 * overlay canvas for the stroke being drawn. Canvases exist only while the page
 * is near the screen, so long notebooks stay light on memory.
 */
export const PageCanvas = memo(function PageCanvas(props: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [drag, setDrag] = useState<PictureDrag | null>(null);
  const [inkPreview, setInkPreview] = useState<InkPreview>(null);
  const tool = useInkSettings((s) => s.tool);
  const selecting = tool === "select" && props.editable;
  const lassoing = tool === "lasso" && props.editable;
  const pictures = usePictures(props.page.images, near);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "120% 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const height = (props.width * PAGE_HEIGHT) / PAGE_WIDTH;
  return (
    <div ref={holder} data-page-surface={props.page.id} className="relative mx-auto" style={{ width: props.width, height }}>
      <div
        className="absolute inset-0 overflow-hidden rounded-sm bg-[#fdfcf8] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_8px_24px_-12px_rgba(0,0,0,0.25)]"
        role="img"
        aria-label={`Page ${props.page.number}`}
      >
        {near && <Surface {...props} height={height} pictures={pictures} hiddenImageId={drag?.id ?? null} inkPreview={lassoing ? inkPreview : null} />}
      </div>
      {near && selecting && (
        <PictureLayer
          pageId={props.page.id}
          pageNumber={props.page.number}
          images={props.page.images}
          pictures={pictures}
          width={props.width}
          selectedId={props.selectedImageId}
          drag={drag}
          onDrag={setDrag}
          onSelect={props.onSelectImage}
          onChange={props.onImagesChange}
        />
      )}
      {near && lassoing && (
        <LassoLayer
          pageId={props.page.id}
          pageNumber={props.page.number}
          strokes={props.page.strokes}
          width={props.width}
          selectedIds={props.selectedStrokeIds}
          onSelect={props.onSelectStrokes}
          onCommit={props.onCommit}
          onPreview={setInkPreview}
          onConvert={props.onConvert}
          onTouchPan={props.onTouchPan}
        />
      )}
    </div>
  );
});

function Surface({
  page,
  width,
  height,
  editable,
  pictures,
  hiddenImageId,
  inkPreview,
  onCommit,
  onTouchPan,
  onPinch,
}: Props & { height: number; pictures: Map<string, PictureEntry>; hiddenImageId: string | null; inkPreview: InkPreview }) {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const isPenStroke = useRef(false);
  // Canvas resolution follows the displayed size and screen density (capped).
  const dpr = useSyncExternalStore(subscribeNothing, () => Math.min(window.devicePixelRatio || 1, 3), () => 1);
  const pixelWidth = Math.round(Math.min(width * dpr, MAX_PIXEL_WIDTH));
  const pixelHeight = Math.round((pixelWidth * PAGE_HEIGHT) / PAGE_WIDTH);
  const scale = pixelWidth / PAGE_WIDTH;

  const strokesRef = useRef(page.strokes);
  useEffect(() => {
    strokesRef.current = page.strokes;
  }, [page.strokes]);

  // Pictures sit between the paper and the ink. One being dragged is hidden here
  // (it follows the pointer in the picture layer instead).
  const paintPictures = useMemo<PaintPicture[]>(
    () =>
      page.images
        .filter((image) => image.id !== hiddenImageId)
        .map((image) => {
          const entry = pictures.get(image.path);
          return { x: image.x, y: image.y, w: image.w, h: image.h, image: entry?.status === "ready" ? entry.image : null, failed: entry?.status === "error" };
        }),
    [page.images, pictures, hiddenImageId],
  );
  const picturesRef = useRef(paintPictures);
  useEffect(() => {
    picturesRef.current = paintPictures;
  }, [paintPictures]);

  // Paper, pictures and committed ink. Painted before the browser shows the frame,
  // so a dropped picture never blinks.
  // A lasso move or resize in progress is shown by painting the moved strokes in place.
  useLayoutEffect(() => {
    const canvas = baseRef.current;
    if (!canvas || !pixelWidth) return;
    const strokes = inkPreview ? transformSelected(page.strokes, inkPreview.ids, inkPreview.t) : page.strokes;
    paintPage(canvas.getContext("2d")!, page.template, strokes, scale, paintPictures);
  }, [page.template, page.strokes, paintPictures, pixelWidth, scale, inkPreview]);

  // Pointer handling lives in refs so drawing never waits for React.
  const drawing = useRef<{
    pointerId: number;
    kind: "ink" | "erase";
    stroke: Stroke;
    before: Stroke[];
    working: Stroke[];
    frame: number | null;
  } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<number | null>(null);

  useEffect(() => {
    const live = liveRef.current;
    if (!live) return;
    const ctx = live.getContext("2d")!;

    const toPage = (event: PointerEvent) => {
      const rect = live.getBoundingClientRect();
      return { x: ((event.clientX - rect.left) / rect.width) * PAGE_WIDTH, y: ((event.clientY - rect.top) / rect.height) * PAGE_HEIGHT };
    };

    const clearLive = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, live.width, live.height);
    };

    const drawEraserRing = (x: number, y: number) => {
      const s = useInkSettings.getState();
      clearLive();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.beginPath();
      ctx.arc(x, y, s.sizes.eraser, 0, Math.PI * 2);
      ctx.lineWidth = 2 / scale;
      ctx.strokeStyle = "rgba(60, 60, 60, 0.6)";
      ctx.stroke();
    };

    const paintFrame = () => {
      const d = drawing.current;
      if (!d) return;
      d.frame = null;
      if (d.kind === "ink") {
        clearLive();
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        drawStroke(ctx, d.stroke, true);
      } else {
        const base = baseRef.current?.getContext("2d");
        if (base) paintPage(base, page.template, d.working, scale, picturesRef.current);
      }
    };

    const schedule = () => {
      const d = drawing.current;
      if (d && d.frame === null) d.frame = requestAnimationFrame(paintFrame);
    };

    const addPoints = (event: PointerEvent) => {
      const d = drawing.current;
      if (!d) return;
      const events = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
      const list = events.length ? events : [event];
      const s = useInkSettings.getState();
      for (const e of list) {
        const { x, y } = toPage(e);
        if (d.kind === "ink") {
          let pressure = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
          // Tilting a pencil shades with a broader, lighter line.
          if (e.pointerType === "pen" && d.stroke.t === "pencil" && (e.tiltX || e.tiltY)) {
            const tilt = Math.min(60, Math.hypot(e.tiltX || 0, e.tiltY || 0)) / 60;
            pressure = Math.min(1, pressure * (1 + tilt * 0.6));
          }
          d.stroke.p.push(...roundPoint(x, y, pressure));
        } else {
          const radius = s.sizes.eraser;
          d.working = s.eraserMode === "area" ? eraseArea(d.working, x, y, radius, newId) : eraseWhole(d.working, x, y, radius);
          drawEraserRing(x, y);
        }
      }
      schedule();
    };

    const finish = (commit: boolean) => {
      const d = drawing.current;
      if (!d) return;
      if (d.frame !== null) cancelAnimationFrame(d.frame);
      drawing.current = null;
      clearLive();
      if (!commit) {
        const base = baseRef.current?.getContext("2d");
        if (base) paintPage(base, page.template, strokesRef.current, scale, picturesRef.current);
        return;
      }
      if (d.kind === "ink" && d.stroke.p.length >= 3) {
        onCommit(page.id, d.before, [...d.before, d.stroke]);
      } else if (d.kind === "erase" && d.working !== d.before) {
        onCommit(page.id, d.before, d.working);
      }
    };

    const onDown = (event: PointerEvent) => {
      const s = useInkSettings.getState();
      if (event.pointerType === "pen") s.markPenSeen();

      if (event.pointerType === "touch") {
        touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.current.size >= 2) {
          // Second finger: cancel any finger stroke and start a pinch.
          if (drawing.current && !isPenStroke.current) finish(false);
          const [a, b] = [...touches.current.values()];
          pinchStart.current = Math.hypot(a.x - b.x, a.y - b.y);
          return;
        }
        if (!editable || !fingerDrawsNow(useInkSettings.getState())) return; // finger pans instead
      }
      if (!editable || drawing.current || s.tool === "select" || s.tool === "lasso") return;
      if (event.pointerType === "mouse" && event.button !== 0) return;

      try {
        live.setPointerCapture(event.pointerId);
      } catch {
        // The pointer already ended (or is synthetic); drawing still works without capture.
      }
      // The pen's eraser end (or barrel button 5) erases.
      const erasing = s.tool === "eraser" || (event.pointerType === "pen" && (event.button === 5 || (event.buttons & 32) === 32));
      isPenStroke.current = event.pointerType === "pen";
      const before = strokesRef.current;
      const tool = s.tool === "eraser" ? "pen" : s.tool;
      drawing.current = {
        pointerId: event.pointerId,
        kind: erasing ? "erase" : "ink",
        stroke: { id: newId(), t: tool, c: s.colors[tool], s: s.sizes[tool], p: [] },
        before,
        working: before,
        frame: null,
      };
      addPoints(event);
      event.preventDefault();
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" && touches.current.has(event.pointerId)) {
        const prev = touches.current.get(event.pointerId)!;
        touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.current.size >= 2 && pinchStart.current) {
          const [a, b] = [...touches.current.values()];
          onPinch(Math.hypot(a.x - b.x, a.y - b.y) / pinchStart.current, false);
          return;
        }
        if (!drawing.current) {
          onTouchPan(event.clientX - prev.x, event.clientY - prev.y);
          return;
        }
      }
      const d = drawing.current;
      if (d && d.pointerId === event.pointerId) {
        addPoints(event);
      } else if (!d && editable && useInkSettings.getState().tool === "eraser" && event.pointerType !== "touch") {
        const { x, y } = toPage(event);
        drawEraserRing(x, y);
      }
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        touches.current.delete(event.pointerId);
        if (pinchStart.current && touches.current.size < 2) {
          pinchStart.current = null;
          onPinch(1, true);
        }
      }
      if (drawing.current?.pointerId === event.pointerId) finish(true);
    };

    const onCancel = (event: PointerEvent) => {
      touches.current.delete(event.pointerId);
      if (drawing.current?.pointerId === event.pointerId) finish(false);
    };

    const onLeave = () => {
      if (!drawing.current) clearLive();
    };

    live.addEventListener("pointerdown", onDown);
    live.addEventListener("pointermove", onMove);
    live.addEventListener("pointerup", onUp);
    live.addEventListener("pointercancel", onCancel);
    live.addEventListener("pointerleave", onLeave);
    return () => {
      live.removeEventListener("pointerdown", onDown);
      live.removeEventListener("pointermove", onMove);
      live.removeEventListener("pointerup", onUp);
      live.removeEventListener("pointercancel", onCancel);
      live.removeEventListener("pointerleave", onLeave);
    };
  }, [editable, onCommit, onPinch, onTouchPan, page.id, page.template, scale]);

  const tool = useInkSettings((s) => s.tool);

  return (
    <>
      <canvas ref={baseRef} width={pixelWidth} height={pixelHeight} className="absolute inset-0" style={{ width, height }} />
      <canvas
        ref={liveRef}
        width={pixelWidth}
        height={pixelHeight}
        className="absolute inset-0 touch-none select-none"
        style={{ width, height, cursor: !editable || tool === "select" || tool === "lasso" ? "default" : tool === "eraser" ? "none" : "crosshair" }}
      />
    </>
  );
}
