"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import type { Quad } from "@/lib/scan/image-ops";

const LABELS = ["Top-left corner", "Top-right corner", "Bottom-right corner", "Bottom-left corner"];

/**
 * The photo with the page outline on top. Drag a corner (or focus it and use
 * the arrow keys) to fit the page edges.
 */
export function CornerEditor({ src, aspect, quad, onChange }: { src: string; aspect: number; quad: Quad; onChange: (quad: Quad) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);

  function moveTo(index: number, x: number, y: number) {
    const next = quad.map((p, i) => (i === index ? { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : p)) as Quad;
    onChange(next);
  }
  function onPointerMove(e: ReactPointerEvent) {
    if (active == null || !box.current) return;
    const r = box.current.getBoundingClientRect();
    moveTo(active, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }
  function onKey(index: number, e: KeyboardEvent) {
    const step = e.shiftKey ? 0.02 : 0.005;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    moveTo(index, quad[index].x + d[0], quad[index].y + d[1]);
  }

  const points = quad.map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ");
  return (
    <div
      ref={box}
      className="relative mx-auto w-full touch-none select-none"
      style={{ aspectRatio: `${1} / ${aspect}`, maxHeight: "65vh", maxWidth: `calc(65vh / ${aspect})` }}
      onPointerMove={onPointerMove}
      onPointerUp={() => setActive(null)}
      onPointerCancel={() => setActive(null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a photo on the device */}
      <img src={src} alt="Captured page" className="absolute inset-0 size-full rounded-lg object-fill" draggable={false} />
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
        <defs>
          <mask id="outside">
            <rect width="1000" height="1000" fill="white" />
            <polygon points={points} fill="black" />
          </mask>
        </defs>
        <rect width="1000" height="1000" fill="black" fillOpacity="0.45" mask="url(#outside)" />
        <polygon points={points} fill="none" stroke="var(--color-primary, #0d9488)" strokeWidth="4" vectorEffect="non-scaling-stroke" />
      </svg>
      {quad.map((p, i) => (
        <button
          key={i}
          type="button"
          aria-label={`${LABELS[i]}. Drag or use the arrow keys to move it.`}
          className="border-primary bg-background/80 absolute size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-[3px] shadow focus-visible:ring-4 focus-visible:outline-none active:cursor-grabbing"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          onPointerDown={(e) => {
            e.preventDefault();
            try {
              box.current?.setPointerCapture(e.pointerId);
            } catch {
              // Some browsers refuse capture for synthetic pointers; dragging still works while over the image.
            }
            setActive(i);
          }}
          onKeyDown={(e) => onKey(i, e)}
        />
      ))}
    </div>
  );
}
