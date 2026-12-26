"use client";

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

import { closePdf, openPdf } from "@/lib/pdf/pdfjs";
import { errorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";

export type PdfState = { pdf: PDFDocumentProxy | null; error: string | null; aspect: number };

/** Opens a PDF from bytes on the device. The document is released on unmount or when the bytes change. */
export function usePdfDocument(data: Blob | Uint8Array | null | undefined): PdfState {
  const [state, setState] = useState<PdfState & { source: unknown }>({ pdf: null, error: null, aspect: 1.414, source: null });

  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
        const pdf = await openPdf(bytes);
        opened = pdf;
        const first = await pdf.getPage(1);
        const viewport = first.getViewport({ scale: 1 });
        if (cancelled) return closePdf(pdf);
        setState({ pdf, error: null, aspect: viewport.height / viewport.width, source: data });
      } catch (error) {
        if (!cancelled) setState({ pdf: null, error: errorMessage(error), aspect: 1.414, source: data });
      }
    })();
    return () => {
      cancelled = true;
      closePdf(opened);
    };
  }, [data]);

  // A result for older bytes is not shown while the new ones open.
  if (state.source !== data) return { pdf: null, error: null, aspect: state.aspect };
  return state;
}

/**
 * One page, drawn when it scrolls near the screen (big PDFs stay light).
 * `width` is the CSS width; the canvas is drawn at device resolution.
 */
export function PdfPageCanvas({
  pdf,
  pageNumber,
  width,
  rotation = 0,
  aspect,
  className,
  eager = false,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  rotation?: number;
  aspect: number;
  className?: string;
  eager?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(eager);
  const [pageAspect, setPageAspect] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (eager || !box.current) return;
    const observer = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)), { rootMargin: "600px 0px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [eager]);

  useEffect(() => {
    if (!visible || !canvas.current) return;
    let task: RenderTask | null = null;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvas.current) return;
        const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
        const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale: (width / base.width) * ratio, rotation: (page.rotate + rotation) % 360 });
        const el = canvas.current;
        el.width = Math.max(1, Math.floor(viewport.width));
        el.height = Math.max(1, Math.floor(viewport.height));
        setPageAspect(base.height / base.width);
        task = page.render({ canvas: el, viewport, background: "#ffffff" });
        await task.promise;
      } catch (error) {
        if (!cancelled && (error as Error)?.name !== "RenderingCancelledException") setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [visible, pdf, pageNumber, width, rotation]);

  const ratio = pageAspect ?? (rotation % 180 ? 1 / aspect : aspect);
  return (
    <div ref={box} className={cn("relative overflow-hidden bg-white shadow-sm", className)} style={{ width, height: Math.round(width * ratio) }}>
      <canvas ref={canvas} className="block size-full" aria-label={`Page ${pageNumber}`} />
      {failed && <p className="absolute inset-0 flex items-center justify-center text-xs text-neutral-500">This page couldn&apos;t be drawn</p>}
    </div>
  );
}
