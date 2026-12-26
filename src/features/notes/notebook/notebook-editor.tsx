"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Eraser,
  EllipsisVertical,
  Hand,
  Highlighter,
  Minus,
  PencilLine,
  PenLine,
  Plus,
  Redo2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { LocalPage } from "@/lib/offline/db";
import { flushPage, getLocalPages, isNetworkError, mergePages, writeLocalPage } from "@/lib/offline/note-sync";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import { addPage, deletePage, listPages, reorderPages, type Note } from "@/services/notes";
import type { Json } from "@/types/database";
import { exportNotebookPdf, exportPagePng } from "./export";
import { parseStrokes, type Stroke } from "./ink";
import { PageCanvas, type PageView } from "./page-canvas";
import { PAGE_TEMPLATES } from "./templates";
import { fingerDrawsNow, HIGHLIGHT_COLORS, INK_COLORS, useInkSettings, type Tool } from "./use-ink-settings";

export type NotebookHandle = {
  flush: () => Promise<void>;
  exportPdf: (title: string) => Promise<void>;
  exportPng: (title: string) => Promise<void>;
};

type Loaded = { pages: LocalPage[]; offline: boolean };

export function NotebookEditor({ note, handleRef, offline }: { note: Note; handleRef: RefObject<NotebookHandle | null>; offline: boolean }) {
  const pages = useQuery({
    queryKey: qk.notePages(note.id),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<Loaded> => {
      try {
        return { pages: await mergePages(await listPages(getSupabase(), note.id)), offline: false };
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        return { pages: await getLocalPages(note.id), offline: true };
      }
    },
  });

  if (pages.isPending) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="aspect-[1240/1754] w-full" />
      </div>
    );
  }
  if (pages.isError) return <p className="text-destructive p-6 text-sm">{errorMessage(pages.error)}</p>;
  if (pages.data.pages.length === 0) {
    return <p className="text-muted-foreground p-6 text-sm">This notebook&apos;s pages haven&apos;t been opened on this device yet. Connect to the internet to load them.</p>;
  }
  return <Notebook key={pages.dataUpdatedAt} noteId={note.id} initial={pages.data.pages} handleRef={handleRef} offline={offline || pages.data.offline} />;
}

type HistoryEntry = { pageId: string; before: Stroke[]; after: Stroke[] };
type SaveStatus = "saved" | "saving" | "offline" | "error";

function toView(page: LocalPage): PageView {
  return { id: page.id, number: page.pageNumber, template: page.template, strokes: parseStrokes(page.strokes) };
}

function Notebook({ noteId, initial, handleRef, offline }: { noteId: string; initial: LocalPage[]; handleRef: RefObject<NotebookHandle | null>; offline: boolean }) {
  const queryClient = useQueryClient();
  const [pages, setPages] = useState<PageView[]>(() => initial.map(toView));
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [status, setStatus] = useState<SaveStatus>(initial.some((p) => p.dirty) ? "offline" : "saved");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<PageView | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const undo = useRef<HistoryEntry[]>([]);
  const redo = useRef<HistoryEntry[]>([]);
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  const syncHist = useCallback(() => setHist({ undo: undo.current.length, redo: redo.current.length }), []);
  const scroller = useRef<HTMLDivElement>(null);
  const bases = useRef(new Map(initial.map((p) => [p.id, p])));
  const timers = useRef(new Map<string, number>());
  const chains = useRef(new Map<string, Promise<unknown>>());
  const pinchBase = useRef<number | null>(null);
  const pagesRef = useRef(pages);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  // ── Saving ────────────────────────────────────────────────────────────────
  const flushOne = useCallback(async (pageId: string) => {
    window.clearTimeout(timers.current.get(pageId));
    timers.current.delete(pageId);
    await chains.current.get(pageId);
    const base = bases.current.get(pageId);
    if (!base?.dirty) return;
    setStatus("saving");
    const result = await flushPage(pageId, base);
    if (result.outcome === "saved" && result.page) {
      const latest = bases.current.get(pageId);
      if (latest) bases.current.set(pageId, { ...latest, baseVersion: result.page.version, dirty: latest.updatedAt !== base.updatedAt });
      if (result.conflict) toast.info("This page was also changed on another device", { description: "That version is kept in the version history." });
      setStatus(timers.current.size > 0 ? "saving" : "saved");
    } else if (result.outcome === "offline") {
      setStatus("offline");
    } else if (result.outcome === "error") {
      setStatus("error");
    }
  }, []);

  const queueSave = useCallback(
    (pageId: string, strokes: Stroke[], template: string) => {
      const base = bases.current.get(pageId);
      if (!base) return;
      const write = (chains.current.get(pageId) ?? Promise.resolve()).then(async () => {
        const next = await writeLocalPage(bases.current.get(pageId) ?? base, { strokes: strokes as unknown as Json, images: base.images, template });
        bases.current.set(pageId, next);
      });
      chains.current.set(pageId, write);
      window.clearTimeout(timers.current.get(pageId));
      timers.current.set(pageId, window.setTimeout(() => void flushOne(pageId), 1000));
      setStatus("saving");
    },
    [flushOne],
  );

  const flushEverything = useCallback(async () => {
    await Promise.all([...bases.current.keys()].map((id) => flushOne(id)));
  }, [flushOne]);

  useEffect(() => {
    const onHidden = () => document.visibilityState === "hidden" && void flushEverything();
    const onOnline = () => void flushEverything();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("online", onOnline);
      void flushEverything();
    };
  }, [flushEverything]);

  // ── Editing ───────────────────────────────────────────────────────────────
  const applyStrokes = useCallback(
    (pageId: string, strokes: Stroke[]) => {
      setPages((list) => list.map((p) => (p.id === pageId ? { ...p, strokes } : p)));
      const template = pagesRef.current.find((p) => p.id === pageId)?.template ?? "blank";
      queueSave(pageId, strokes, template);
    },
    [queueSave],
  );

  const onCommit = useCallback(
    (pageId: string, before: Stroke[], after: Stroke[]) => {
      undo.current = [...undo.current.slice(-99), { pageId, before, after }];
      redo.current = [];
      syncHist();
      applyStrokes(pageId, after);
    },
    [applyStrokes, syncHist],
  );

  const doUndo = useCallback(() => {
    const entry = undo.current.pop();
    if (!entry) return;
    redo.current.push(entry);
    syncHist();
    applyStrokes(entry.pageId, entry.before);
  }, [applyStrokes, syncHist]);

  const doRedo = useCallback(() => {
    const entry = redo.current.pop();
    if (!entry) return;
    undo.current.push(entry);
    syncHist();
    applyStrokes(entry.pageId, entry.after);
  }, [applyStrokes, syncHist]);

  // ── Layout, zoom and touch panning ───────────────────────────────────────
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const pageWidth = Math.max(240, Math.min(containerWidth - 32, 880)) * zoom;

  const onTouchPan = useCallback((dx: number, dy: number) => {
    scroller.current?.scrollBy({ left: -dx, top: -dy });
  }, []);

  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  const onPinch = useCallback((factor: number, done: boolean) => {
    if (pinchBase.current === null) pinchBase.current = zoomRef.current;
    setZoom(Math.min(3, Math.max(0.5, Math.round(pinchBase.current * factor * 20) / 20)));
    if (done) pinchBase.current = null;
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setZoom((z) => Math.min(3, Math.max(0.5, Math.round((z - event.deltaY * 0.002) * 20) / 20)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Track which page is on screen.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      const children = Array.from(el.querySelectorAll<HTMLElement>("[data-page-number]"));
      const middle = el.getBoundingClientRect().top + el.clientHeight / 3;
      let current = 1;
      for (const child of children) if (child.getBoundingClientRect().top <= middle) current = Number(child.dataset.pageNumber);
      setCurrentPage(current);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable=true]")) return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) doRedo();
        else doUndo();
      } else if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        doRedo();
      } else if (!mod && !event.altKey) {
        const map: Record<string, Tool> = { p: "pen", b: "pencil", h: "highlighter", e: "eraser" };
        const tool = map[event.key.toLowerCase()];
        if (tool) useInkSettings.getState().setTool(tool);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doRedo, doUndo]);

  // ── Pages ─────────────────────────────────────────────────────────────────
  async function insertPage(afterIndex: number, template: string) {
    if (offline) return toast.error("Pages can be added when you're online.");
    setBusy(true);
    try {
      await flushEverything();
      const supabase = getSupabase();
      const created = await addPage(supabase, noteId, pagesRef.current.length + 1, template);
      const order = [...pagesRef.current.map((p) => p.id)];
      order.splice(afterIndex + 1, 0, created.id);
      if (afterIndex + 1 < pagesRef.current.length) await reorderPages(supabase, noteId, order);
      const merged = await mergePages(await listPages(supabase, noteId));
      merged.forEach((p) => bases.current.set(p.id, bases.current.get(p.id)?.dirty ? bases.current.get(p.id)! : p));
      setPages(merged.map((p) => ({ ...toView(p), strokes: pagesRef.current.find((x) => x.id === p.id)?.strokes ?? toView(p).strokes })));
      void queryClient.invalidateQueries({ queryKey: qk.notes, refetchType: "none" });
      window.setTimeout(() => {
        scroller.current?.querySelector(`[data-page-id="${created.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function removePage(page: PageView) {
    await flushOne(page.id);
    await deletePage(getSupabase(), noteId, page.id);
    bases.current.delete(page.id);
    undo.current = undo.current.filter((e) => e.pageId !== page.id);
    redo.current = redo.current.filter((e) => e.pageId !== page.id);
    syncHist();
    setPages((list) => list.filter((p) => p.id !== page.id).map((p, i) => ({ ...p, number: i + 1 })));
    void queryClient.invalidateQueries({ queryKey: qk.notes, refetchType: "none" });
    toast.success("Page deleted", { description: "Use version history to bring it back." });
  }

  function setTemplate(page: PageView, template: string) {
    setPages((list) => list.map((p) => (p.id === page.id ? { ...p, template } : p)));
    queueSave(page.id, page.strokes, template);
  }

  // ── Export ────────────────────────────────────────────────────────────────
  useImperativeHandle(
    handleRef,
    () => ({
      flush: flushEverything,
      exportPdf: (title) => exportNotebookPdf(pagesRef.current, title),
      exportPng: (title) => {
        const page = pagesRef.current[Math.max(0, currentPage - 1)] ?? pagesRef.current[0];
        return exportPagePng(page, title, page.number);
      },
    }),
    [currentPage, flushEverything],
  );

  const editable = true;

  return (
    <div className="flex h-[calc(100dvh-10.5rem)] min-h-[420px] flex-col md:h-[calc(100dvh-9rem)]">
      <InkToolbar
        canUndo={hist.undo > 0}
        canRedo={hist.redo > 0}
        onUndo={doUndo}
        onRedo={doRedo}
        zoom={zoom}
        setZoom={setZoom}
        status={status}
        onRetry={() => void flushEverything()}
        onAddPage={() => void insertPage(pagesRef.current.length - 1, pagesRef.current[pagesRef.current.length - 1]?.template ?? "ruled")}
        busy={busy}
        offline={offline}
        page={`${currentPage} / ${pages.length}`}
      />
      <div ref={scroller} className="bg-muted/60 min-h-0 flex-1 overflow-auto overscroll-contain">
        <div className="flex flex-col gap-6 px-4 py-6" style={{ width: pageWidth + 32 > containerWidth ? pageWidth + 32 : undefined }}>
          {containerWidth > 0 &&
            pages.map((page, index) => (
              <section key={page.id} data-page-id={page.id} data-page-number={page.number} className="mx-auto" style={{ width: pageWidth }}>
                <div className="text-muted-foreground mb-1.5 flex items-center justify-between text-xs">
                  <span>Page {page.number}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs" aria-label={`Page ${page.number} options`}>
                        <EllipsisVertical />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem disabled={offline || busy} onSelect={() => void insertPage(index, page.template)}>
                        Insert page after
                      </DropdownMenuItem>
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>Paper</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          {PAGE_TEMPLATES.map((t) => (
                            <DropdownMenuItem key={t.id} onSelect={() => setTemplate(page, t.id)}>
                              {t.name} {page.template === t.id && "✓"}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuItem disabled={page.strokes.length === 0} onSelect={() => onCommit(page.id, page.strokes, [])}>
                        Clear page
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" disabled={offline || pages.length <= 1} onSelect={() => setDeleting(page)}>
                        Delete page
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <PageCanvas page={page} width={pageWidth} editable={editable} onCommit={onCommit} onTouchPan={onTouchPan} onPinch={onPinch} />
              </section>
            ))}
          <Button
            variant="outline"
            className="mx-auto"
            disabled={busy || offline}
            onClick={() => void insertPage(pages.length - 1, pages[pages.length - 1]?.template ?? "ruled")}
          >
            {busy ? <Spinner /> : <Plus />} Add page
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete page ${deleting?.number ?? ""}?`}
        description="The page and its writing are removed. A copy is kept in the version history."
        confirmLabel="Delete page"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await getSupabase().rpc("note_snapshot", { p_note_id: noteId, p_reason: "manual" });
            await removePage(deleting);
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </div>
  );
}

// ── Toolbar ──────────────────────────────────────────────────────────────────
const TOOLS: { id: Tool; label: string; icon: LucideIcon; key: string }[] = [
  { id: "pen", label: "Pen", icon: PenLine, key: "P" },
  { id: "pencil", label: "Pencil", icon: PencilLine, key: "B" },
  { id: "highlighter", label: "Highlighter", icon: Highlighter, key: "H" },
  { id: "eraser", label: "Eraser", icon: Eraser, key: "E" },
];

function IconTool({ label, icon: Icon, active, disabled, onClick, hint }: { label: string; icon: LucideIcon; active?: boolean; disabled?: boolean; onClick: () => void; hint?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          className={cn("shrink-0", active && "bg-primary/15 text-primary")}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {hint && <span className="text-muted-foreground ml-2">{hint}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

function InkToolbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  setZoom,
  status,
  onRetry,
  onAddPage,
  busy,
  offline,
  page,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  status: SaveStatus;
  onRetry: () => void;
  onAddPage: () => void;
  busy: boolean;
  offline: boolean;
  page: string;
}) {
  const s = useInkSettings();
  const fingerDraws = fingerDrawsNow(s);
  const colors = s.tool === "highlighter" ? HIGHLIGHT_COLORS : INK_COLORS;
  const color = s.tool === "eraser" ? null : s.colors[s.tool];
  const size = s.sizes[s.tool];
  const sizeRange = s.tool === "eraser" ? { min: 6, max: 60 } : { min: 1, max: 20 };

  return (
    <div role="toolbar" aria-label="Writing tools" className="bg-background flex items-center gap-0.5 overflow-x-auto border-b px-2 py-1.5 [scrollbar-width:none]">
      <IconTool label="Undo" hint="Ctrl+Z" icon={Undo2} disabled={!canUndo} onClick={onUndo} />
      <IconTool label="Redo" hint="Ctrl+Y" icon={Redo2} disabled={!canRedo} onClick={onRedo} />
      <Separator orientation="vertical" className="mx-1 h-5! shrink-0" />
      {TOOLS.map((tool) => (
        <IconTool key={tool.id} label={tool.label} hint={tool.key} icon={tool.icon} active={s.tool === tool.id} onClick={() => s.setTool(tool.id)} />
      ))}
      <Separator orientation="vertical" className="mx-1 h-5! shrink-0" />
      {s.tool !== "eraser" ? (
        <div className="flex shrink-0 items-center gap-1 px-1" role="radiogroup" aria-label="Colour">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={`Colour ${c}`}
              onClick={() => s.setColor(c)}
              className={cn("size-6 shrink-0 rounded-full border-2 border-transparent", color === c && "ring-primary ring-2 ring-offset-1")}
              style={{ background: c }}
            />
          ))}
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-1 px-1" role="radiogroup" aria-label="Eraser type">
          {(
            [
              { id: "stroke", label: "Whole strokes" },
              { id: "area", label: "Precise" },
            ] as const
          ).map((m) => (
            <Button key={m.id} variant={s.eraserMode === m.id ? "secondary" : "ghost"} size="sm" role="radio" aria-checked={s.eraserMode === m.id} onClick={() => s.setEraserMode(m.id)}>
              {m.label}
            </Button>
          ))}
        </div>
      )}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="shrink-0 gap-2" aria-label="Thickness">
            <span className="bg-foreground inline-block rounded-full" style={{ width: Math.max(4, Math.min(18, size)), height: Math.max(4, Math.min(18, size)) }} />
            <span className="text-xs tabular-nums">{size}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-56">
          <p className="mb-3 text-sm font-medium">{s.tool === "eraser" ? "Eraser size" : "Thickness"}</p>
          <Slider min={sizeRange.min} max={sizeRange.max} step={1} value={[size]} onValueChange={([v]) => s.setSize(v)} aria-label="Thickness" />
        </PopoverContent>
      </Popover>
      <IconTool
        label={fingerDraws ? "Finger draws (tap to scroll with finger instead)" : "Finger scrolls; only the pen writes (tap to draw with finger)"}
        icon={Hand}
        active={fingerDraws}
        onClick={() => s.setFingerDraws(!fingerDraws)}
      />
      <Separator orientation="vertical" className="mx-1 h-5! shrink-0" />
      <IconTool label="Zoom out" hint="Ctrl + scroll" icon={Minus} disabled={zoom <= 0.5} onClick={() => setZoom(Math.max(0.5, Math.round((zoom - 0.25) * 4) / 4))} />
      <button type="button" className="hover:bg-accent shrink-0 rounded px-1.5 py-1 text-xs tabular-nums" onClick={() => setZoom(1)} aria-label="Fit width">
        {Math.round(zoom * 100)}%
      </button>
      <IconTool label="Zoom in" icon={Plus} disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, Math.round((zoom + 0.25) * 4) / 4))} />
      <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
        <span className="text-muted-foreground hidden text-xs tabular-nums sm:inline">Page {page}</span>
        {status === "error" ? (
          <Button variant="ghost" size="sm" className="text-destructive" onClick={onRetry}>
            Not saved · Retry
          </Button>
        ) : (
          <span className="text-muted-foreground flex items-center gap-1 text-xs" aria-live="polite">
            {status === "saving" && <Spinner className="size-3" />}
            {status === "saved" ? "Saved" : status === "saving" ? "Saving…" : "Saved on this device"}
          </span>
        )}
        <Button size="sm" variant="outline" disabled={busy || offline} onClick={onAddPage} className="hidden sm:inline-flex">
          <Plus /> Page
        </Button>
      </div>
    </div>
  );
}
