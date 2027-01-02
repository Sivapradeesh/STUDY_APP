"use client";

import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Camera, Check, Crop, Download, FolderDown, ImagePlus, Pencil, RefreshCw, RotateCcw, RotateCw, ScanLine, SwitchCamera, Trash2, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUserId } from "@/features/auth/auth-provider";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { documentHref, downloadBlob } from "@/features/documents/document-actions";
import { saveGeneratedFile } from "@/features/documents/upload";
import { IMAGE_ACCEPT } from "@/lib/files/file-types";
import { imagesToPdf } from "@/lib/pdf/tools";
import { FULL_QUAD, type ScanEdits, type ScanFilter } from "@/lib/scan/image-ops";
import { decodeImage, detectCorners, imageDataToBlob, processImage } from "@/lib/scan/processor";
import { errorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import { CAMERA_MESSAGES, captureFrame, useCamera } from "./camera";
import { CornerEditor } from "./corner-editor";

type ScanPage = { id: string; source: Blob; url: string; width: number; height: number; edits: ScanEdits; thumb: string | null };
type View = "capture" | "pages" | "edit";

const DEFAULT_EDITS: ScanEdits = { quad: FULL_QUAD, turns: 0, filter: "enhance", brightness: 0, contrast: 0 };
const FILTERS: { value: ScanFilter; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "enhance", label: "Enhanced" },
  { value: "grayscale", label: "Grey" },
  { value: "bw", label: "B & W" },
];
const MAX_PAGES = 60;

function defaultName() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Scan ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}`;
}

async function processedBlob(page: ScanPage, maxSide: number, quality = 0.82) {
  const source = await decodeImage(page.source, Math.max(maxSide * 1.3, 1200));
  return imageDataToBlob(await processImage(source, page.edits, maxSide), "image/jpeg", quality);
}

export function ScannerPage() {
  const router = useRouter();
  const userId = useUserId();
  const camera = useCamera();
  const video = useRef<HTMLVideoElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [view, setView] = useState<View>("capture");
  const [editing, setEditing] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [flash, setFlash] = useState(false);
  const [name, setName] = useState(defaultName);
  const [destination, setDestination] = useState<Destination>({ subjectId: null, folderId: null });
  const [saving, setSaving] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [readText, setReadText] = useState(true);

  // Object URLs are released when the scanner closes.
  useEffect(() => {
    const set = urls.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  useEffect(() => {
    const el = video.current;
    if (el && camera.state.status === "live") {
      el.srcObject = camera.state.stream;
      void el.play().catch(() => undefined);
    }
  }, [camera.state]);

  // Unsaved scans would be lost by leaving.
  useEffect(() => {
    if (!pages.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pages.length]);

  const objectUrl = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return url;
  };
  const dropUrl = (url: string | null) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    urls.current.delete(url);
  };

  async function refreshThumb(page: ScanPage) {
    try {
      const thumb = objectUrl(await processedBlob(page, 480, 0.75));
      setPages((list) =>
        list.map((p) => {
          if (p.id !== page.id) return p;
          dropUrl(p.thumb);
          return { ...p, thumb };
        }),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function addImage(source: Blob) {
    if (pages.length >= MAX_PAGES) {
      toast.error(`A scan can have up to ${MAX_PAGES} pages. Save this one and start another.`);
      return;
    }
    const bitmap = await createImageBitmap(source, { imageOrientation: "from-image" }).catch(() => null);
    if (!bitmap) {
      toast.error("That image couldn't be read. Try a JPG or PNG.");
      return;
    }
    const { width, height } = bitmap;
    bitmap.close();
    const quad = (await detectCorners(source).catch(() => null)) ?? FULL_QUAD;
    const page: ScanPage = { id: crypto.randomUUID(), source, url: objectUrl(source), width, height, edits: { ...DEFAULT_EDITS, quad }, thumb: null };
    setPages((list) => [...list, page]);
    void refreshThumb(page);
  }

  async function capture() {
    if (!video.current) return;
    setCapturing(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 150);
    try {
      await addImage(await captureFrame(video.current));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setCapturing(false);
    }
  }

  async function importFiles(list: FileList | null) {
    if (!list?.length) return;
    for (const file of Array.from(list)) {
      if (!file.type.startsWith("image/")) {
        toast.error(`“${file.name}” isn't an image.`);
        continue;
      }
      await addImage(file);
    }
    setView((v) => (v === "capture" && camera.state.status !== "live" ? "pages" : v));
  }

  function removePage(id: string) {
    setPages((list) => {
      const page = list.find((p) => p.id === id);
      if (page) {
        dropUrl(page.url);
        dropUrl(page.thumb);
      }
      return list.filter((p) => p.id !== id);
    });
  }

  function updatePage(id: string, edits: ScanEdits) {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    setPages((list) => list.map((p) => (p.id === id ? { ...p, edits } : p)));
    void refreshThumb({ ...page, edits });
  }

  async function buildPdf(): Promise<Blob> {
    const images = [];
    setSaving({ done: 0, total: pages.length + 1 });
    for (let i = 0; i < pages.length; i++) {
      const blob = await processedBlob(pages[i], 2480);
      images.push({ bytes: new Uint8Array(await blob.arrayBuffer()), type: "jpeg" as const });
      setSaving({ done: i + 1, total: pages.length + 1 });
    }
    const pdf = await imagesToPdf(images, { pageSize: "fit", orientation: "auto", margin: 0 });
    return new Blob([pdf as BlobPart], { type: "application/pdf" });
  }

  const fileName = `${(name.trim() || defaultName()).slice(0, 200)}.pdf`;

  /** OCR of each page on this device, so the saved PDF can be searched and used with AI. */
  async function recognisePages(): Promise<string | null> {
    try {
      const { recogniseImage, joinPages } = await import("@/lib/ocr/ocr");
      const texts: string[] = [];
      for (let i = 0; i < pages.length; i++) {
        setSaving({ done: i, total: pages.length, label: `Reading text… page ${i + 1} of ${pages.length}` });
        const blob = await processedBlob(pages[i], 2000, 0.9);
        texts.push((await recogniseImage(blob)).text);
      }
      const text = joinPages(texts);
      return text.trim() ? text : null;
    } catch {
      toast.warning("The text couldn't be read, so the scan is saved without it. You can try again from the document.");
      return null;
    }
  }

  async function save() {
    try {
      const pdf = await buildPdf();
      const text = readText ? await recognisePages() : null;
      setSaving({ done: 1, total: 1, label: "Saving…" });
      const doc = await saveGeneratedFile(pdf, fileName, "application/pdf", { userId, ...destination, source: "scan", text: text ? { text, source: "ocr" } : null });
      toast.success("Scan saved to Documents");
      pages.forEach((p) => {
        dropUrl(p.url);
        dropUrl(p.thumb);
      });
      setPages([]);
      camera.stop();
      router.push(documentHref(doc.id));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(null);
    }
  }

  async function download() {
    try {
      downloadBlob(await buildPdf(), fileName);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(null);
    }
  }

  const live = camera.state.status === "live";
  const editPage = pages.find((p) => p.id === editing);

  const hiddenInputs = (
    <>
      <input ref={importInput} type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" aria-label="Import images" onChange={(e) => void importFiles(e.target.files).finally(() => (e.target.value = ""))} />
      <input ref={photoInput} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Take a photo with the camera app" onChange={(e) => void importFiles(e.target.files).finally(() => (e.target.value = ""))} />
    </>
  );

  if (view === "edit" && editPage) {
    return (
      <PageEditor
        key={editPage.id}
        page={editPage}
        index={pages.indexOf(editPage)}
        total={pages.length}
        onDone={(edits) => {
          updatePage(editPage.id, edits);
          setView("pages");
        }}
        onApplyAll={(edits) => {
          pages.forEach((p) => updatePage(p.id, { ...p.edits, filter: edits.filter, brightness: edits.brightness, contrast: edits.contrast }));
          toast.success("Look applied to every page");
        }}
        onDelete={() => {
          removePage(editPage.id);
          setView("pages");
        }}
        onCancel={() => setView("pages")}
      />
    );
  }

  if (view === "capture") {
    return (
      <div>
        <PageHeader title="Scan documents" description="Photograph pages, straighten and clean them up, then save them as one PDF." />
        {hiddenInputs}
        <div className="relative overflow-hidden rounded-2xl bg-black">
          {live ? (
            <>
              <video ref={video} playsInline muted className="mx-auto max-h-[70vh] w-full object-contain" aria-label="Camera view" />
              {flash && <div className="absolute inset-0 bg-white/70" />}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/70 to-transparent p-4">
                <div className="flex w-24 gap-1">
                  {camera.state.status === "live" && camera.state.canSwitch && (
                    <Button variant="secondary" size="icon" onClick={() => void camera.switchCamera()} aria-label="Switch camera">
                      <SwitchCamera />
                    </Button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void capture()}
                  disabled={capturing}
                  aria-label="Take photo of page"
                  className="flex size-18 items-center justify-center rounded-full border-4 border-white bg-white/20 transition active:scale-95 disabled:opacity-60"
                >
                  {capturing ? <Spinner className="size-6 text-white" /> : <span className="size-13 rounded-full bg-white" />}
                </button>
                <div className="flex w-24 justify-end">
                  <Button onClick={() => setView("pages")} disabled={!pages.length}>
                    <Check /> {pages.length ? `Done (${pages.length})` : "Done"}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center text-white">
              <ScanLine className="size-12 opacity-80" />
              {camera.state.status === "error" ? (
                <p className="max-w-md text-sm text-white/90">{CAMERA_MESSAGES[camera.state.reason]}</p>
              ) : (
                <p className="max-w-md text-sm text-white/80">Place the page on a darker surface with good light. Hold the phone straight above it.</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                {camera.state.status !== "error" || camera.state.reason === "denied" || camera.state.reason === "busy" || camera.state.reason === "failed" ? (
                  <Button size="lg" onClick={() => void camera.start()} disabled={camera.state.status === "starting"}>
                    {camera.state.status === "starting" ? <Spinner /> : <Camera />} {camera.state.status === "error" ? "Try the camera again" : "Start camera"}
                  </Button>
                ) : null}
                <Button size="lg" variant="secondary" onClick={() => photoInput.current?.click()}>
                  <Camera /> Use camera app
                </Button>
                <Button size="lg" variant="secondary" onClick={() => importInput.current?.click()}>
                  <ImagePlus /> Import images
                </Button>
              </div>
            </div>
          )}
        </div>
        {pages.length > 0 && (
          <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
            {pages.map((p, i) => (
              <div key={p.id} className="bg-muted relative h-20 w-16 shrink-0 overflow-hidden rounded-md border">
                {p.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a photo on the device
                  <img src={p.thumb} alt={`Page ${i + 1}`} className="size-full object-cover" />
                ) : (
                  <Spinner className="m-auto mt-7 size-4" />
                )}
                <span className="absolute right-0.5 bottom-0.5 rounded bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
              </div>
            ))}
            <Button variant="outline" className="ml-auto shrink-0" onClick={() => setView("pages")}>
              Review {pages.length} {pages.length === 1 ? "page" : "pages"}
            </Button>
          </div>
        )}
        <p className="text-muted-foreground mt-4 text-xs">Photos stay on this device until you save the PDF. Pages are found and straightened automatically; you can adjust every corner.</p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Scan documents"
        description={`${pages.length} ${pages.length === 1 ? "page" : "pages"}. Drag to reorder, tap a page to crop or adjust it.`}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setView("capture");
                if (!live) void camera.start();
              }}
            >
              <Camera /> Add pages
            </Button>
            <Button variant="outline" onClick={() => importInput.current?.click()}>
              <ImagePlus /> Import
            </Button>
          </>
        }
      />
      {hiddenInputs}
      {pages.length === 0 ? (
        <div className="rounded-xl border border-dashed py-16 text-center">
          <p className="text-muted-foreground mb-4 text-sm">No pages yet.</p>
          <Button onClick={() => setView("capture")}>
            <Camera /> Start scanning
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <PageGrid
            pages={pages}
            onReorder={setPages}
            onEdit={(id) => {
              setEditing(id);
              setView("edit");
              camera.stop();
            }}
            onDelete={removePage}
            onRotate={(p, by) => updatePage(p.id, { ...p.edits, turns: (p.edits.turns + by + 4) % 4 })}
          />
          <div className="bg-card grid h-fit gap-4 rounded-xl border p-4 lg:sticky lg:top-20">
            <div className="grid gap-2">
              <Label htmlFor="scan-name">File name</Label>
              <Input id="scan-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            </div>
            <DestinationSelect value={destination} onChange={setDestination} idPrefix="scan" />
            <div className="flex items-start justify-between gap-3">
              <div className="grid gap-1">
                <Label htmlFor="scan-ocr">Make text searchable</Label>
                <p className="text-muted-foreground text-xs">Reads printed English text on this device (OCR) so search and Ask AI can use it.</p>
              </div>
              <Switch id="scan-ocr" checked={readText} onCheckedChange={setReadText} disabled={!!saving} />
            </div>
            {saving && (
              <div className="grid gap-1" role="status">
                <p className="text-muted-foreground text-xs">{saving.label ?? `Making the PDF… ${Math.round((saving.done / saving.total) * 100)}%`}</p>
                <Progress value={(saving.done / saving.total) * 100} className="h-1.5" />
              </div>
            )}
            <Button onClick={() => void save()} disabled={!!saving}>
              {saving ? <Spinner /> : <FolderDown />} Save PDF to Documents
            </Button>
            <Button variant="outline" onClick={() => void download()} disabled={!!saving}>
              <Download /> Download PDF
            </Button>
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                if (!window.confirm("Discard all scanned pages?")) return;
                pages.forEach((p) => {
                  dropUrl(p.url);
                  dropUrl(p.thumb);
                });
                setPages([]);
                setView("capture");
              }}
              disabled={!!saving}
            >
              <X /> Discard scan
            </Button>
            <p className="text-muted-foreground text-xs">
              Prefer to edit it more later? Save it, then use <Link href="/pdf-tools" className="underline">PDF tools</Link>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function PageGrid({
  pages,
  onReorder,
  onEdit,
  onDelete,
  onRotate,
}: {
  pages: ScanPage[];
  onReorder: (pages: ScanPage[]) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onRotate: (page: ScanPage, by: number) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(pages, pages.findIndex((p) => p.id === active.id), pages.findIndex((p) => p.id === over.id)));
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
          {pages.map((page, i) => (
            <PageTile key={page.id} page={page} index={i} onEdit={() => onEdit(page.id)} onDelete={() => onDelete(page.id)} onRotate={(by) => onRotate(page, by)} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function PageTile({ page, index, onEdit, onDelete, onRotate }: { page: ScanPage; index: number; onEdit: () => void; onDelete: () => void; onRotate: (by: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition: transition }}
      className={cn("bg-card flex flex-col gap-2 rounded-xl border p-2", isDragging && "z-20 shadow-xl")}
      {...attributes}
      {...listeners}
    >
      <button type="button" onClick={onEdit} className="bg-muted flex h-44 items-center justify-center overflow-hidden rounded-md" aria-label={`Edit page ${index + 1}`}>
        {page.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- a photo on the device
          <img src={page.thumb} alt="" className="max-h-full max-w-full object-contain" draggable={false} />
        ) : (
          <Spinner />
        )}
      </button>
      <div className="flex items-center">
        <span className="tabular flex-1 pl-1 text-xs">Page {index + 1}</span>
        <Button variant="ghost" size="icon-sm" onClick={() => onRotate(1)} aria-label={`Rotate page ${index + 1}`}>
          <RotateCw />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Crop or adjust page ${index + 1}`}>
          <Pencil />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Delete page ${index + 1}`}>
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

function PageEditor({
  page,
  index,
  total,
  onDone,
  onApplyAll,
  onDelete,
  onCancel,
}: {
  page: ScanPage;
  index: number;
  total: number;
  onDone: (edits: ScanEdits) => void;
  onApplyAll: (edits: ScanEdits) => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const [edits, setEdits] = useState<ScanEdits>(page.edits);
  const [tab, setTab] = useState("crop");
  const [preview, setPreview] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const decoded = useRef<ImageData | null>(null);

  // Live preview of the adjusted page, computed in the worker.
  useEffect(() => {
    if (tab !== "adjust") return;
    let cancelled = false;
    let made: string | null = null;
    const timer = setTimeout(async () => {
      try {
        if (!decoded.current) decoded.current = await decodeImage(page.source, 1400);
        const copy = new ImageData(new Uint8ClampedArray(decoded.current.data), decoded.current.width, decoded.current.height);
        const out = await processImage(copy, edits, 1000);
        const blob = await imageDataToBlob(out, "image/jpeg", 0.8);
        if (cancelled) return;
        made = URL.createObjectURL(blob);
        setPreview((old) => {
          if (old) URL.revokeObjectURL(old);
          return made;
        });
      } catch (error) {
        if (!cancelled) toast.error(errorMessage(error));
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, edits, page.source]);

  useEffect(() => () => setPreview((old) => (old && URL.revokeObjectURL(old), null)), []);

  async function autoDetect() {
    setDetecting(true);
    const quad = await detectCorners(page.source).catch(() => null);
    setDetecting(false);
    if (quad) setEdits((e) => ({ ...e, quad }));
    else toast.info("The page edges weren't clear. Drag the corners to fit.");
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onCancel} aria-label="Back without changes">
          <X />
        </Button>
        <h1 className="flex-1 text-lg font-semibold">
          Page {index + 1} of {total}
        </h1>
        <Button variant="ghost" size="icon" onClick={onDelete} aria-label="Delete this page">
          <Trash2 />
        </Button>
        <Button onClick={() => onDone(edits)}>
          <Check /> Done
        </Button>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4 w-full">
          <TabsTrigger value="crop" className="flex-1">
            <Crop /> Crop
          </TabsTrigger>
          <TabsTrigger value="adjust" className="flex-1">
            <Wand2 /> Adjust
          </TabsTrigger>
        </TabsList>
        <TabsContent value="crop" className="grid gap-3">
          <CornerEditor src={page.url} aspect={page.height / page.width} quad={edits.quad} onChange={(quad) => setEdits((e) => ({ ...e, quad }))} />
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void autoDetect()} disabled={detecting}>
              {detecting ? <Spinner /> : <Wand2 />} Find edges
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEdits((e) => ({ ...e, quad: FULL_QUAD }))}>
              <RefreshCw /> Whole photo
            </Button>
          </div>
          <p className="text-muted-foreground text-center text-xs">Drag the four corners onto the page&apos;s corners. The page is straightened when you save.</p>
        </TabsContent>
        <TabsContent value="adjust" className="grid gap-4">
          <div className="bg-muted flex min-h-[40vh] items-center justify-center rounded-xl p-2">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- a processed photo on the device
              <img src={preview} alt="Adjusted page preview" className="max-h-[55vh] max-w-full rounded shadow" />
            ) : (
              <Spinner />
            )}
          </div>
          <ToggleGroup type="single" value={edits.filter} onValueChange={(v) => v && setEdits((e) => ({ ...e, filter: v as ScanFilter }))} variant="outline" className="w-full" aria-label="Look">
            {FILTERS.map((f) => (
              <ToggleGroupItem key={f.value} value={f.value} className="flex-1">
                {f.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Brightness {edits.brightness > 0 ? `+${edits.brightness}` : edits.brightness}</Label>
              <Slider value={[edits.brightness]} min={-60} max={60} step={5} onValueChange={([v]) => setEdits((e) => ({ ...e, brightness: v }))} aria-label="Brightness" />
            </div>
            <div className="grid gap-2">
              <Label>Contrast {edits.contrast > 0 ? `+${edits.contrast}` : edits.contrast}</Label>
              <Slider value={[edits.contrast]} min={-60} max={60} step={5} onValueChange={([v]) => setEdits((e) => ({ ...e, contrast: v }))} aria-label="Contrast" />
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setEdits((e) => ({ ...e, turns: (e.turns + 3) % 4 }))}>
              <RotateCcw /> Rotate left
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEdits((e) => ({ ...e, turns: (e.turns + 1) % 4 }))}>
              <RotateCw /> Rotate right
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEdits((e) => ({ ...e, brightness: 0, contrast: 0 }))}>
              Reset
            </Button>
            {total > 1 && (
              <Button variant="secondary" size="sm" onClick={() => onApplyAll(edits)}>
                Use this look on all pages
              </Button>
            )}
          </div>
        </TabsContent>
      </Tabs>
      {(edits.filter === "bw" || edits.filter === "enhance") && tab === "adjust" && (
        <Alert className="mt-4">
          <AlertDescription className="text-xs">Enhanced and B &amp; W remove shadows and whiten the paper. Use Original for photos and colour diagrams.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
