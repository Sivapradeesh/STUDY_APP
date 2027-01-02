"use client";

import { Trash2 } from "lucide-react";
import { useId, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { movedRect, resizedRect, type PageImage, type PictureEntry, type Rect } from "./pictures";

export type PictureDrag = { id: string; rect: Rect };

type Gesture = { pointerId: number; id: string; mode: "move" | "resize"; x: number; y: number; rect: Rect; latest: Rect; moved: boolean };

type Props = {
  pageId: string;
  pageNumber: number;
  images: PageImage[];
  pictures: Map<string, PictureEntry>;
  /** Displayed page width in CSS pixels. */
  width: number;
  selectedId: string | null;
  drag: PictureDrag | null;
  onDrag: (drag: PictureDrag | null) => void;
  onSelect: (pageId: string, imageId: string | null) => void;
  onChange: (pageId: string, before: PageImage[], after: PageImage[]) => void;
};

const pct = (value: number, of: number) => `${(value / of) * 100}%`;

/**
 * Sits over a page while the Select tool is on: pictures can be picked, dragged,
 * resized from the corner and deleted, or moved with the keyboard.
 */
export function PictureLayer({ pageId, pageNumber, images, pictures, width, selectedId, drag, onDrag, onSelect, onChange }: Props) {
  const hintId = useId();
  const gesture = useRef<Gesture | null>(null);
  const unitsPerPixel = PAGE_WIDTH / width;

  function update(id: string, rect: Rect) {
    onChange(
      pageId,
      images,
      images.map((image) => (image.id === id ? { ...image, ...rect } : image)),
    );
  }

  function remove(id: string) {
    onChange(
      pageId,
      images,
      images.filter((image) => image.id !== id),
    );
    onSelect(pageId, null);
  }

  function start(event: ReactPointerEvent<HTMLElement>, image: PageImage, mode: Gesture["mode"]) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (gesture.current) return;
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget.closest("[data-picture]") as HTMLElement | null)?.focus({ preventScroll: true });
    onSelect(pageId, image.id);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer already ended; the gesture still works without capture.
    }
    const rect = { x: image.x, y: image.y, w: image.w, h: image.h };
    gesture.current = { pointerId: event.pointerId, id: image.id, mode, x: event.clientX, y: event.clientY, rect, latest: rect, moved: false };
  }

  function move(event: ReactPointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    // A small wobble while clicking isn't a drag.
    if (!g.moved && Math.hypot(event.clientX - g.x, event.clientY - g.y) < 3) return;
    g.moved = true;
    const dx = (event.clientX - g.x) * unitsPerPixel;
    const dy = (event.clientY - g.y) * unitsPerPixel;
    g.latest = g.mode === "move" ? movedRect(g.rect, dx, dy) : resizedRect(g.rect, dx, dy);
    onDrag({ id: g.id, rect: g.latest });
  }

  function end(event: ReactPointerEvent<HTMLElement>, commit: boolean) {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (commit && g.moved) update(g.id, g.latest);
    onDrag(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>, image: PageImage) {
    const step = event.shiftKey ? 40 : 8;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const arrow = arrows[event.key];
    if (arrow) {
      event.preventDefault();
      update(image.id, movedRect(image, arrow[0], arrow[1]));
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      update(image.id, resizedRect(image, image.w * (event.key === "-" ? -0.1 : 0.1), 0));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(image.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onSelect(pageId, null);
      event.currentTarget.blur();
    }
  }

  return (
    <div
      className="absolute inset-0"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onSelect(pageId, null);
      }}
    >
      <p id={hintId} className="sr-only">
        Drag to move it, or drag its corner to resize. Arrow keys move it, plus and minus change its size, and Delete removes it.
      </p>
      {images.map((image, index) => {
        const dragging = drag?.id === image.id;
        const rect = dragging ? drag.rect : image;
        const selected = selectedId === image.id;
        const entry = pictures.get(image.path);
        return (
          <div
            key={image.id}
            data-picture
            role="button"
            tabIndex={0}
            aria-label={`Picture ${index + 1} on page ${pageNumber}`}
            aria-describedby={hintId}
            aria-pressed={selected}
            className={cn(
              "absolute cursor-move touch-none outline-offset-0 select-none",
              selected ? "outline-primary outline-2 outline-solid" : "outline-primary/50 outline-1 outline-dashed",
            )}
            style={{ left: pct(rect.x, PAGE_WIDTH), top: pct(rect.y, PAGE_HEIGHT), width: pct(rect.w, PAGE_WIDTH), height: pct(rect.h, PAGE_HEIGHT) }}
            onPointerDown={(event) => start(event, image, "move")}
            onPointerMove={move}
            onPointerUp={(event) => end(event, true)}
            onPointerCancel={(event) => end(event, false)}
            onLostPointerCapture={(event) => end(event, true)}
            onKeyDown={(event) => onKeyDown(event, image)}
            onFocus={() => onSelect(pageId, image.id)}
          >
            {/* While dragging, the picture follows the pointer here; the page shows it again when it's dropped. */}
            {dragging && entry?.status === "ready" && (
              // eslint-disable-next-line @next/next/no-img-element -- a private signed link that's already loaded; next/image can't optimise it
              <img src={entry.image.src} alt="" draggable={false} className="pointer-events-none size-full opacity-90" />
            )}
            {selected && !dragging && (
              <Button
                type="button"
                size="icon-xs"
                variant="secondary"
                className="absolute top-1 right-1 shadow-md"
                aria-label={`Delete picture ${index + 1}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => remove(image.id)}
              >
                <Trash2 />
              </Button>
            )}
            {/* Stays mounted while resizing: it holds the pointer for the whole gesture. */}
            {selected && (
              <span
                aria-hidden
                className="absolute -right-3 -bottom-3 flex size-6 cursor-nwse-resize items-center justify-center"
                onPointerDown={(event) => start(event, image, "resize")}
              >
                <span className="bg-primary size-3.5 rounded-full border-2 border-white shadow" />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
