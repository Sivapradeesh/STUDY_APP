"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, Eraser, Hand, Highlighter, PenLine, Square, Type, Undo2 } from "lucide-react";
import { getStroke } from "perfect-freehand";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PdfPageCanvas, usePdfDocument } from "@/features/documents/pdf-canvas";
import { baseName, PDF_ACCEPT } from "@/lib/files/file-types";
import { drawMarks, type PdfMark } from "@/lib/pdf/tools";
import { cn } from "@/lib/utils";
import { ResultPanel, RunProgress, useToolRun } from "./result-panel";
import { FilePicker, SourceList, NO_FILES, type SourceFile, type ToolProps } from "./source-files";

type Tool = "hand" | "highlight" | "highlighter" | "pen" | "text" | "eraser";

const COLORS = [
  { value: "#facc15", label: "Yellow" },
  { value: "#4ade80", label: "Green" },
  { value: "#f472b6", label: "Pink" },
  { value: "#60a5fa", label: "Blue" },
  { value: "#ef4444", label: "Red" },
  { value: "#111827", label: "Black" },
];

type Mark = PdfMark & { id: string };

/** perfect-freehand outline → closed SVG path. */
function outlinePath(points: number[][]): string {
  if (points.length < 2) return "";
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + " Z";
}

export function AnnotateTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const run = useToolRun(tool.operation, files);
  const { pdf, error, aspect } = usePdfDocument(files[0]?.blob);

  if (run.result) {
    return (
      <ResultPanel
        result={run.result}
        inputs={files}
        onReset={() => {
          run.reset();
          setFiles([]);
        }}
      />
    );
  }
  if (!files.length) return <FilePicker accept={PDF_ACCEPT} kinds={["pdf"]} multiple={false} label="Choose a PDF" hint="PDF, up to 50 MB" onAdd={(f) => setFiles(f.slice(0, 1))} />;
  return (
    <div className="grid gap-4">
      <SourceList files={files} onChange={setFiles} reorderable={false} />
      {error ? (
        <p className="text-destructive text-sm">{error}</p>
      ) : !pdf ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : (
        <Editor key={files[0].key} pdf={pdf} aspect={aspect} file={files[0]} run={run} />
      )}
    </div>
  );
}

function Editor({ pdf, aspect, file, run }: { pdf: PDFDocumentProxy; aspect: number; file: SourceFile; run: ReturnType<typeof useToolRun> }) {
  const [page, setPage] = useState(0);
  const [tool, setTool] = useState<Tool>("highlight");
  const [color, setColor] = useState(COLORS[0].value);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [undo, setUndo] = useState<Mark[][]>([]);
  const [frame, setFrame] = useState<{ widthPt: number; aspect: number } | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(260, Math.min(el.clientWidth, 900))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void pdf.getPage(page + 1).then((p) => {
      const v = p.getViewport({ scale: 1, rotation: p.rotate });
      if (!cancelled) setFrame({ widthPt: v.width, aspect: v.height / v.width });
    });
    return () => {
      cancelled = true;
    };
  }, [pdf, page]);

  const commit = (next: Mark[]) => {
    setUndo((u) => [...u.slice(-50), marks]);
    setMarks(next);
  };

  const go = () =>
    void run.run(async () => {
      const out = await drawMarks(
        new Uint8Array(await file.blob.arrayBuffer()),
        marks.map((m) => {
          const { id, ...mark } = m;
          void id;
          return mark as PdfMark;
        }),
      );
      return {
        outputs: [{ name: `${baseName(file.name)} (annotated).pdf`, blob: new Blob([out as BlobPart], { type: "application/pdf" }) }],
        note: "Your marks are part of the pages in this copy. The original file isn't changed.",
        options: { marks: marks.length },
      };
    });

  const pageAspect = frame?.aspect ?? aspect;
  const pxPerPt = frame ? width / frame.widthPt : 1;
  const onPage = marks.filter((m) => m.page === page);

  return (
    <div className="grid gap-3">
      <div className="bg-background/90 sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-10 flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 backdrop-blur">
        <ToggleGroup type="single" value={tool} onValueChange={(v) => v && setTool(v as Tool)} aria-label="Tool">
          <ToggleGroupItem value="hand" aria-label="Scroll (no drawing)">
            <Hand />
          </ToggleGroupItem>
          <ToggleGroupItem value="highlight" aria-label="Highlight area">
            <Square />
          </ToggleGroupItem>
          <ToggleGroupItem value="highlighter" aria-label="Highlighter">
            <Highlighter />
          </ToggleGroupItem>
          <ToggleGroupItem value="pen" aria-label="Pen">
            <PenLine />
          </ToggleGroupItem>
          <ToggleGroupItem value="text" aria-label="Text note">
            <Type />
          </ToggleGroupItem>
          <ToggleGroupItem value="eraser" aria-label="Eraser (tap a mark to remove it)">
            <Eraser />
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="flex gap-1" role="radiogroup" aria-label="Colour">
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={color === c.value}
              aria-label={c.label}
              onClick={() => setColor(c.value)}
              className={cn("size-6 rounded-full border-2", color === c.value ? "border-foreground" : "border-transparent")}
              style={{ background: c.value }}
            />
          ))}
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => undo.length && (setMarks(undo[undo.length - 1]), setUndo(undo.slice(0, -1)))} disabled={!undo.length} aria-label="Undo">
          <Undo2 />
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} aria-label="Previous page">
            <ChevronLeft />
          </Button>
          <span className="tabular text-sm">
            {page + 1} / {pdf.numPages}
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => setPage((p) => Math.min(pdf.numPages - 1, p + 1))} disabled={page >= pdf.numPages - 1} aria-label="Next page">
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div ref={container} className="bg-muted/60 overflow-x-auto rounded-xl p-2 sm:p-4">
        <div className="relative mx-auto" style={{ width, height: Math.round(width * pageAspect) }}>
          <PdfPageCanvas key={page} pdf={pdf} pageNumber={page + 1} width={width} aspect={pageAspect} eager />
          <Overlay
            tool={tool}
            color={color}
            page={page}
            marks={onPage}
            pageAspect={pageAspect}
            pxPerPt={pxPerPt}
            onAdd={(m) => commit([...marks, m])}
            onRemove={(id) => commit(marks.filter((m) => m.id !== id))}
          />
        </div>
      </div>
      <p className="text-muted-foreground text-xs">
        {marks.length} {marks.length === 1 ? "mark" : "marks"} on {new Set(marks.map((m) => m.page)).size} {new Set(marks.map((m) => m.page)).size === 1 ? "page" : "pages"}. Highlights are drawn as see-through colour over the page (they don&apos;t select text).
      </p>
      <RunProgress busy={run.busy} progress={run.progress} />
      <div>
        <Button size="lg" onClick={go} disabled={!marks.length || run.busy}>
          {run.busy && <Spinner />} Save annotated copy
        </Button>
      </div>
    </div>
  );
}

function Overlay({
  tool,
  color,
  page,
  marks,
  pageAspect,
  pxPerPt,
  onAdd,
  onRemove,
}: {
  tool: Tool;
  color: string;
  page: number;
  marks: Mark[];
  pageAspect: number;
  pxPerPt: number;
  onAdd: (mark: Mark) => void;
  onRemove: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [points, setPoints] = useState<number[][] | null>(null);
  const [typing, setTyping] = useState<{ x: number; y: number; text: string } | null>(null);
  const textSize = 12;

  const frac = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const strokeSize = tool === "highlighter" ? 22 : 3.5;
  // Strokes are built in a square-unit space (x 0–1000, y 0–1000·aspect) so their width is even, then stored per axis in 0–1000.
  const toStored = (outline: number[][]) => outline.map(([x, y]) => [x, y / pageAspect]);
  const live = points ? outlinePath(toStored(getStroke(points, { size: strokeSize, thinning: tool === "pen" ? 0.5 : 0, smoothing: 0.6, streamline: 0.5 }))) : "";

  function down(e: ReactPointerEvent) {
    if (tool === "hand" || tool === "eraser" || e.button > 0) return;
    const p = frac(e);
    if (tool === "text") {
      if (typing?.text.trim()) finishText();
      setTyping({ x: p.x, y: p.y, text: "" });
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (tool === "highlight") setRect({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    else setPoints([[p.x * 1000, p.y * 1000 * pageAspect, e.pressure || 0.5]]);
  }
  function move(e: ReactPointerEvent) {
    if (rect) {
      const p = frac(e);
      setRect({ ...rect, x1: p.x, y1: p.y });
    } else if (points) {
      const p = frac(e);
      setPoints([...points, [p.x * 1000, p.y * 1000 * pageAspect, e.pressure || 0.5]]);
    }
  }
  function up() {
    if (rect) {
      const x = Math.min(rect.x0, rect.x1);
      const y = Math.min(rect.y0, rect.y1);
      const w = Math.abs(rect.x1 - rect.x0);
      const h = Math.abs(rect.y1 - rect.y0);
      if (w > 0.005 && h > 0.003) onAdd({ id: crypto.randomUUID(), type: "rect", page, x, y, w, h, color, opacity: 0.35 });
      setRect(null);
    } else if (points) {
      if (points.length > 1 && live) onAdd({ id: crypto.randomUUID(), type: "path", page, d: live, color, opacity: tool === "highlighter" ? 0.35 : 1 });
      setPoints(null);
    }
  }
  function finishText() {
    if (typing?.text.trim()) onAdd({ id: crypto.randomUUID(), type: "text", page, x: typing.x, y: typing.y, text: typing.text.trim().slice(0, 500), size: textSize, color });
    setTyping(null);
  }

  const drawing = tool !== "hand";
  return (
    <div
      ref={box}
      className={cn("absolute inset-0", drawing && "touch-none", tool === "text" && "cursor-text", (tool === "highlight" || tool === "pen" || tool === "highlighter") && "cursor-crosshair")}
      style={{ pointerEvents: drawing ? "auto" : "none" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {marks.map((m) =>
          m.type === "rect" ? (
            <rect
              key={m.id}
              x={m.x * 1000}
              y={m.y * 1000}
              width={m.w * 1000}
              height={m.h * 1000}
              fill={m.color}
              fillOpacity={m.opacity}
              className={tool === "eraser" ? "cursor-pointer hover:stroke-red-500" : undefined}
              style={{ mixBlendMode: "multiply" }}
              onPointerDown={tool === "eraser" ? () => onRemove(m.id) : undefined}
            />
          ) : m.type === "path" ? (
            <path key={m.id} d={m.d} fill={m.color} fillOpacity={m.opacity} style={m.opacity < 1 ? { mixBlendMode: "multiply" } : undefined} className={tool === "eraser" ? "cursor-pointer" : undefined} onPointerDown={tool === "eraser" ? () => onRemove(m.id) : undefined} />
          ) : null,
        )}
        {rect && <rect x={Math.min(rect.x0, rect.x1) * 1000} y={Math.min(rect.y0, rect.y1) * 1000} width={Math.abs(rect.x1 - rect.x0) * 1000} height={Math.abs(rect.y1 - rect.y0) * 1000} fill={color} fillOpacity={0.35} />}
        {live && <path d={live} fill={color} fillOpacity={tool === "highlighter" ? 0.35 : 1} />}
      </svg>
      {marks.map((m) =>
        m.type === "text" ? (
          <div
            key={m.id}
            className={cn("absolute font-sans whitespace-pre leading-[1.2]", tool === "eraser" && "cursor-pointer outline-dashed outline-1 outline-red-400")}
            style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, fontSize: m.size * pxPerPt, color: m.color, fontFamily: "Helvetica, Arial, sans-serif" }}
            onPointerDown={tool === "eraser" ? (e) => (e.stopPropagation(), onRemove(m.id)) : undefined}
          >
            {m.text}
          </div>
        ) : null,
      )}
      {typing && (
        <textarea
          autoFocus
          value={typing.text}
          onChange={(e) => setTyping({ ...typing, text: e.target.value })}
          onBlur={finishText}
          onKeyDown={(e) => {
            if (e.key === "Escape") setTyping(null);
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              finishText();
            }
          }}
          onPointerDown={(e) => e.stopPropagation()}
          placeholder="Type a note"
          aria-label="Text note"
          rows={1}
          className="absolute min-w-32 resize rounded border border-dashed border-blue-500 bg-white/80 p-0 leading-[1.2] outline-none"
          style={{ left: `${typing.x * 100}%`, top: `${typing.y * 100}%`, fontSize: textSize * pxPerPt, color, fontFamily: "Helvetica, Arial, sans-serif" }}
        />
      )}
    </div>
  );
}
