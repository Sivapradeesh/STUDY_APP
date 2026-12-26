"use client";

import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Check, GripVertical, RotateCcw, RotateCw, Trash2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { PdfPageCanvas, usePdfDocument } from "@/features/documents/pdf-canvas";
import { baseName, PDF_ACCEPT } from "@/lib/files/file-types";
import { composePages } from "@/lib/pdf/tools";
import { cn } from "@/lib/utils";
import { ResultPanel, RunProgress, useToolRun } from "./result-panel";
import { FilePicker, SourceList, NO_FILES, type SourceFile, type ToolProps } from "./source-files";

type Mode = "organize" | "rotate" | "delete-pages" | "extract";
type PageItem = { key: string; index: number; rotate: number };

const HINT: Record<Mode, string> = {
  organize: "Drag pages to reorder them. Rotate or remove any page with its buttons.",
  rotate: "Select pages (or use Select all), then turn them. You can also turn a single page with its button.",
  "delete-pages": "Select the pages to remove, then press Delete selected.",
  extract: "Select the pages to copy into a new PDF. They keep the order shown.",
};

export function PageOrganizerTool({ tool, initial = NO_FILES }: ToolProps) {
  const mode = tool.id as Mode;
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
  if (!files.length) {
    return <FilePicker accept={PDF_ACCEPT} kinds={["pdf"]} multiple={false} label="Choose a PDF" hint="PDF, up to 50 MB" onAdd={(f) => setFiles(f.slice(0, 1))} />;
  }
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
        <Organizer key={files[0].key} pdf={pdf} aspect={aspect} mode={mode} file={files[0]} run={run} />
      )}
    </div>
  );
}

function Organizer({ pdf, aspect, mode, file, run }: { pdf: PDFDocumentProxy; aspect: number; mode: Mode; file: SourceFile; run: ReturnType<typeof useToolRun> }) {
  const initial = useMemo<PageItem[]>(() => Array.from({ length: pdf.numPages }, (_, i) => ({ key: `p${i}`, index: i, rotate: 0 })), [pdf]);
  const [items, setItems] = useState<PageItem[]>(initial);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const changed = items.length !== initial.length || items.some((p, i) => p.index !== i || p.rotate % 360 !== 0);
  const draggable = mode === "organize" || mode === "extract";

  function toggle(key: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  const turn = (keys: Set<string> | string[], by: number) => setItems((list) => list.map((p) => ((keys instanceof Set ? keys.has(p.key) : keys.includes(p.key)) ? { ...p, rotate: (p.rotate + by + 360) % 360 } : p)));
  const remove = (keys: Set<string>) => {
    setItems((list) => list.filter((p) => !keys.has(p.key)));
    setSelected(new Set());
  };

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setItems((list) => arrayMove(list, list.findIndex((p) => p.key === active.id), list.findIndex((p) => p.key === over.id)));
  }

  const picks = mode === "extract" ? items.filter((p) => selected.has(p.key)) : items;
  const suffix = { organize: "reordered", rotate: "rotated", "delete-pages": "edited", extract: "extract" }[mode];
  const go = () =>
    void run.run(async () => {
      const out = await composePages(new Uint8Array(await file.blob.arrayBuffer()), picks.map((p) => ({ index: p.index, rotate: p.rotate })));
      return {
        outputs: [{ name: `${baseName(file.name)} (${suffix}).pdf`, blob: new Blob([out as BlobPart], { type: "application/pdf" }) }],
        options: { pages: picks.length, of: initial.length },
      };
    });

  const runLabel = mode === "extract" ? (picks.length ? `Extract ${picks.length} ${picks.length === 1 ? "page" : "pages"}` : "Select pages to extract") : "Save as new PDF";
  const canRun = mode === "extract" ? picks.length > 0 : changed && items.length > 0;

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground text-sm">{HINT[mode]}</p>
      <div className="bg-background/90 sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-10 flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 backdrop-blur">
        <Button variant="ghost" size="sm" onClick={() => setSelected(selected.size === items.length ? new Set() : new Set(items.map((p) => p.key)))}>
          {selected.size === items.length ? "Select none" : "Select all"}
        </Button>
        <span className="text-muted-foreground text-sm">
          {selected.size} of {items.length} selected
        </span>
        <div className="ml-auto flex flex-wrap gap-1">
          {mode !== "extract" && (
            <>
              <Button variant="outline" size="sm" onClick={() => turn(selected, -90)} disabled={!selected.size}>
                <RotateCcw /> Left
              </Button>
              <Button variant="outline" size="sm" onClick={() => turn(selected, 90)} disabled={!selected.size}>
                <RotateCw /> Right
              </Button>
              <Button variant="outline" size="sm" onClick={() => remove(selected)} disabled={!selected.size || selected.size === items.length}>
                <Trash2 /> Delete selected
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setItems(initial);
              setSelected(new Set());
            }}
            disabled={!changed}
          >
            <Undo2 /> Reset
          </Button>
        </div>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((p) => p.key)} strategy={rectSortingStrategy}>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
            {items.map((item, position) => (
              <PageThumb
                key={item.key}
                item={item}
                position={position}
                pdf={pdf}
                aspect={aspect}
                selected={selected.has(item.key)}
                draggable={draggable}
                onToggle={() => toggle(item.key)}
                onTurn={(by) => turn([item.key], by)}
                onDelete={mode === "extract" || items.length === 1 ? undefined : () => remove(new Set([item.key]))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <RunProgress busy={run.busy} progress={run.progress} />
      <div>
        <Button size="lg" onClick={go} disabled={!canRun || run.busy}>
          {run.busy && <Spinner />} {runLabel}
        </Button>
        {mode !== "extract" && !changed && <p className="text-muted-foreground mt-2 text-xs">Make a change to save a new copy. The original file isn&apos;t changed.</p>}
      </div>
    </div>
  );
}

function PageThumb({
  item,
  position,
  pdf,
  aspect,
  selected,
  draggable,
  onToggle,
  onTurn,
  onDelete,
}: {
  item: PageItem;
  position: number;
  pdf: PDFDocumentProxy;
  aspect: number;
  selected: boolean;
  draggable: boolean;
  onToggle: () => void;
  onTurn: (by: number) => void;
  onDelete?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key, disabled: !draggable });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition: transition }}
      className={cn("bg-card group relative flex flex-col items-center gap-2 rounded-xl border p-2", selected && "border-primary ring-primary/30 ring-2", isDragging && "z-20 shadow-xl")}
    >
      <button type="button" onClick={onToggle} className="relative flex h-44 w-full items-center justify-center" aria-pressed={selected} aria-label={`Page ${item.index + 1}${selected ? ", selected" : ""}`}>
        <PdfPageCanvas pdf={pdf} pageNumber={item.index + 1} width={item.rotate % 180 ? 150 : Math.min(124, 170 / aspect)} rotation={item.rotate} aspect={aspect} className="max-h-44 rounded-sm" />
        <span className={cn("absolute top-1 left-1 flex size-6 items-center justify-center rounded-full border-2 bg-white/90 text-white", selected ? "border-primary bg-primary" : "border-neutral-400")}>
          {selected && <Check className="size-4" />}
        </span>
      </button>
      <div className="flex w-full items-center gap-0.5">
        {draggable && (
          <button type="button" className="text-muted-foreground cursor-grab touch-none p-1" aria-label={`Move page ${item.index + 1}`} {...attributes} {...listeners}>
            <GripVertical className="size-4" />
          </button>
        )}
        <span className="tabular flex-1 text-center text-xs">
          {position + 1}
          {position !== item.index && <span className="text-muted-foreground"> (was {item.index + 1})</span>}
        </span>
        <Button variant="ghost" size="icon-sm" onClick={() => onTurn(90)} aria-label={`Rotate page ${item.index + 1}`}>
          <RotateCw />
        </Button>
        {onDelete && (
          <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Delete page ${item.index + 1}`}>
            <Trash2 />
          </Button>
        )}
      </div>
    </li>
  );
}
