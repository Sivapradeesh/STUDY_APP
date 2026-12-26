"use client";

import { Copy, Download, FolderDown } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { downloadBlob } from "@/features/documents/document-actions";
import { saveGeneratedFile } from "@/features/documents/upload";
import { baseName, IMAGE_ACCEPT, PDF_ACCEPT } from "@/lib/files/file-types";
import { COMPRESSION_LEVELS, pdfToImages, prepareImage, rasterisePdf } from "@/lib/pdf/browser-tools";
import { closePdf, extractText, openPdf } from "@/lib/pdf/pdfjs";
import {
  addPageNumbers,
  addWatermark,
  chunkPages,
  imagesToPdf,
  mergePdfs,
  optimisePdf,
  pageCountOf,
  pageNumberLabel,
  parsePageList,
  parseRangeGroups,
  splitPdf,
  type ImagePageOptions,
  type PageNumberFormat,
  type PageNumberPosition,
} from "@/lib/pdf/tools";
import { errorMessage } from "@/lib/supabase/errors";
import { formatBytes } from "@/lib/utilities/format";
import type { ToolDef } from "./registry";
import { ResultPanel, RunProgress, useToolRun, type ToolOutput } from "./result-panel";
import { FilePicker, SourceList, NO_FILES, type SourceFile, type ToolProps } from "./source-files";

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: "application/pdf" });
const bytesOf = async (file: SourceFile) => new Uint8Array(await file.blob.arrayBuffer());

/** Page count of a PDF on the device, or an error message. */
export function usePageCount(file: SourceFile | undefined) {
  const [state, setState] = useState<{ key: string; count: number | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    bytesOf(file)
      .then(pageCountOf)
      .then((count) => !cancelled && setState({ key: file.key, count, error: null }))
      .catch((error) => !cancelled && setState({ key: file.key, count: null, error: errorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [file]);
  return state?.key === file?.key ? state : null;
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

/** Common layout: choose input → options → run → result. */
export function ToolFrame({
  tool,
  files,
  setFiles,
  multiple,
  options,
  runLabel,
  canRun,
  onRun,
  run,
  zipName,
}: {
  tool: ToolDef;
  files: SourceFile[];
  setFiles: (files: SourceFile[]) => void;
  multiple: boolean;
  options?: ReactNode;
  runLabel: string;
  canRun: boolean;
  onRun: () => void;
  run: ReturnType<typeof useToolRun>;
  zipName?: string;
}) {
  const images = tool.input === "images";
  if (run.result) {
    return (
      <ResultPanel
        result={run.result}
        inputs={files}
        zipName={zipName}
        onReset={() => {
          run.reset();
          setFiles([]);
        }}
      />
    );
  }
  return (
    <div className="grid gap-5">
      {(files.length === 0 || multiple) && (
        <FilePicker
          accept={images ? IMAGE_ACCEPT : PDF_ACCEPT}
          kinds={images ? ["image"] : ["pdf"]}
          multiple={multiple}
          label={files.length ? "Add more" : images ? "Choose images" : multiple ? "Choose PDFs" : "Choose a PDF"}
          hint={images ? "JPG, PNG or WebP" : "PDF, up to 50 MB"}
          onAdd={(added) => setFiles(multiple ? [...files, ...added] : added.slice(0, 1))}
        />
      )}
      {files.length > 0 && <SourceList files={files} onChange={setFiles} reorderable={multiple} />}
      {files.length > 0 && options && <div className="bg-card grid gap-4 rounded-xl border p-4 sm:p-5">{options}</div>}
      {files.length > 0 && (
        <div className="grid gap-3">
          <RunProgress busy={run.busy} progress={run.progress} />
          <div>
            <Button size="lg" onClick={onRun} disabled={!canRun || run.busy}>
              {run.busy && <Spinner />} {runLabel}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Images to PDF ─────────────────────────────────────────────────────────────

export function ImagesToPdfTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [opts, setOpts] = useState<ImagePageOptions>({ pageSize: "a4", orientation: "auto", margin: 24 });
  const [name, setName] = useState("");
  const run = useToolRun(tool.operation, files);

  const go = () =>
    void run.run(async (progress) => {
      const images = [];
      for (let i = 0; i < files.length; i++) {
        images.push(await prepareImage(files[i].blob));
        progress(i + 1, files.length + 1);
      }
      const pdf = await imagesToPdf(images, opts);
      const title = (name.trim() || (files.length === 1 ? baseName(files[0].name) : "Images")).slice(0, 200);
      return { outputs: [{ name: `${title}.pdf`, blob: pdfBlob(pdf) }], options: { ...opts, images: files.length } };
    });

  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple
      run={run}
      canRun={files.length > 0}
      onRun={go}
      runLabel={`Create PDF${files.length ? ` (${files.length} ${files.length === 1 ? "page" : "pages"})` : ""}`}
      options={
        <>
          <p className="text-muted-foreground text-sm">Drag the images into the order you want the pages.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Page size" htmlFor="page-size">
              <Select value={opts.pageSize} onValueChange={(v) => setOpts({ ...opts, pageSize: v as ImagePageOptions["pageSize"] })}>
                <SelectTrigger id="page-size" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="a4">A4</SelectItem>
                  <SelectItem value="letter">US Letter</SelectItem>
                  <SelectItem value="fit">Same as each image</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Orientation" htmlFor="orientation">
              <Select value={opts.orientation} onValueChange={(v) => setOpts({ ...opts, orientation: v as ImagePageOptions["orientation"] })} disabled={opts.pageSize === "fit"}>
                <SelectTrigger id="orientation" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Match each image</SelectItem>
                  <SelectItem value="portrait">Portrait</SelectItem>
                  <SelectItem value="landscape">Landscape</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Margin" htmlFor="margin">
              <Select value={String(opts.margin)} onValueChange={(v) => setOpts({ ...opts, margin: Number(v) })} disabled={opts.pageSize === "fit"}>
                <SelectTrigger id="margin" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">None</SelectItem>
                  <SelectItem value="24">Small</SelectItem>
                  <SelectItem value="48">Large</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="File name" htmlFor="pdf-name">
            <Input id="pdf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={files.length === 1 ? baseName(files[0].name) : "Images"} maxLength={200} />
          </Field>
        </>
      }
    />
  );
}

// ── Merge ─────────────────────────────────────────────────────────────────────

export function MergeTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [name, setName] = useState("");
  const run = useToolRun(tool.operation, files);
  const go = () =>
    void run.run(async () => {
      const merged = await mergePdfs(await Promise.all(files.map(bytesOf)));
      return { outputs: [{ name: `${(name.trim() || `${baseName(files[0].name)} (merged)`).slice(0, 200)}.pdf`, blob: pdfBlob(merged) }], options: { files: files.length } };
    });
  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple
      run={run}
      canRun={files.length >= 2}
      onRun={go}
      runLabel={files.length < 2 ? "Add at least 2 PDFs" : `Merge ${files.length} PDFs`}
      options={
        <>
          <p className="text-muted-foreground text-sm">Drag the files into order. Pages are joined top to bottom.</p>
          <Field label="File name" htmlFor="merge-name">
            <Input id="merge-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={files[0] ? `${baseName(files[0].name)} (merged)` : "Merged"} maxLength={200} />
          </Field>
        </>
      }
    />
  );
}

// ── Split ─────────────────────────────────────────────────────────────────────

type SplitMode = "ranges" | "every" | "each";

export function SplitTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [mode, setMode] = useState<SplitMode>("ranges");
  const [ranges, setRanges] = useState("");
  const [every, setEvery] = useState(2);
  const run = useToolRun(tool.operation, files);
  const count = usePageCount(files[0]);
  const pages = count?.count ?? 0;

  let groups: number[][] = [];
  let problem: string | null = count?.error ?? null;
  if (pages && !problem) {
    try {
      groups = mode === "ranges" ? (ranges.trim() ? parseRangeGroups(ranges, pages) : []) : chunkPages(pages, mode === "each" ? 1 : Math.max(1, every));
    } catch (error) {
      problem = errorMessage(error);
    }
  }

  const go = () =>
    void run.run(async () => {
      const parts = await splitPdf(await bytesOf(files[0]), groups);
      const base = baseName(files[0].name);
      const label = (g: number[]) => (g.length === 1 ? `p${g[0] + 1}` : `p${g[0] + 1}-${g[g.length - 1] + 1}`);
      return {
        outputs: parts.map((bytes, i) => ({ name: `${base} (${label(groups[i])}).pdf`, blob: pdfBlob(bytes) })),
        options: { mode, parts: parts.length },
      };
    });

  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple={false}
      run={run}
      zipName={files[0] ? `${baseName(files[0].name)} (split).zip` : undefined}
      canRun={groups.length > 0 && !problem}
      onRun={go}
      runLabel={groups.length ? `Split into ${groups.length} ${groups.length === 1 ? "file" : "files"}` : "Split"}
      options={
        <>
          <p className="text-sm">{pages ? `${pages} pages` : count?.error ? "" : "Reading the PDF…"}</p>
          <RadioGroup value={mode} onValueChange={(v) => setMode(v as SplitMode)} className="grid gap-3">
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="ranges" /> By page ranges
            </label>
            {mode === "ranges" && (
              <div className="ml-6 grid gap-1">
                <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="e.g. 1-3, 4-6, 7-" aria-label="Page ranges" />
                <p className="text-muted-foreground text-xs">Each range becomes its own file. Separate ranges with commas; “7-” means to the end.</p>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="every" /> Every
              <Input type="number" min={1} max={Math.max(1, pages)} value={every} onChange={(e) => setEvery(Math.max(1, Number(e.target.value) || 1))} className="h-8 w-20" aria-label="Pages per file" disabled={mode !== "every"} />
              pages
            </label>
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="each" /> One file per page
            </label>
          </RadioGroup>
          {problem && <p className="text-destructive text-sm">{problem}</p>}
        </>
      }
    />
  );
}

// ── Compress ──────────────────────────────────────────────────────────────────

type CompressLevel = "light" | "balanced" | "small";

export function CompressTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [level, setLevel] = useState<CompressLevel>("balanced");
  const run = useToolRun(tool.operation, files);
  const go = () =>
    void run.run(async (progress) => {
      const input = await bytesOf(files[0]);
      const out = level === "light" ? await optimisePdf(input) : await rasterisePdf(input, COMPRESSION_LEVELS[level], progress);
      const before = files[0].blob.size;
      const name = `${baseName(files[0].name)} (compressed).pdf`;
      if (out.byteLength >= before) {
        return {
          outputs: [{ name, blob: files[0].blob }],
          note: `This PDF is already as small as this setting can make it (${formatBytes(before)}), so the original is kept.${level === "light" ? " Try a stronger setting." : ""}`,
          options: { level, before, after: before },
        };
      }
      const saved = Math.round((1 - out.byteLength / before) * 100);
      return {
        outputs: [{ name, blob: pdfBlob(out) }],
        note: `${formatBytes(before)} → ${formatBytes(out.byteLength)} (${saved}% smaller).${level !== "light" ? " Pages were saved as images, so text can no longer be selected or searched." : ""}`,
        options: { level, before, after: out.byteLength },
      };
    });
  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple={false}
      run={run}
      canRun={files.length === 1}
      onRun={go}
      runLabel="Compress"
      options={
        <RadioGroup value={level} onValueChange={(v) => setLevel(v as CompressLevel)} className="grid gap-3">
          {(
            [
              ["light", "Light", "Removes unused data. Keeps text sharp and selectable. Small savings."],
              ["balanced", "Balanced", "Re-saves pages as good-quality images. Big savings for scans and photos."],
              ["small", "Smallest", "Lower image quality for the smallest file."],
            ] as const
          ).map(([value, title, text]) => (
            <label key={value} className="flex items-start gap-3 text-sm">
              <RadioGroupItem value={value} className="mt-0.5" />
              <span>
                <span className="font-medium">{title}</span>
                <span className="text-muted-foreground block">{text}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
      }
    />
  );
}

// ── Watermark ─────────────────────────────────────────────────────────────────

export function WatermarkTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [text, setText] = useState("DRAFT");
  const [fontSize, setFontSize] = useState(56);
  const [opacity, setOpacity] = useState(25);
  const [angle, setAngle] = useState(45);
  const [color, setColor] = useState("#888888");
  const [layout, setLayout] = useState<"center" | "tiled">("center");
  const [pageList, setPageList] = useState("");
  const count = usePageCount(files[0]);
  const run = useToolRun(tool.operation, files);

  const go = () =>
    void run.run(async () => {
      const pages = pageList.trim() && count?.count ? parsePageList(pageList, count.count) : undefined;
      const out = await addWatermark(await bytesOf(files[0]), { text, fontSize, opacity: opacity / 100, angle, color, layout, pages });
      return { outputs: [{ name: `${baseName(files[0].name)} (watermarked).pdf`, blob: pdfBlob(out) }], options: { layout, fontSize, opacity, angle } };
    });

  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple={false}
      run={run}
      canRun={!!text.trim()}
      onRun={go}
      runLabel="Add watermark"
      options={
        <>
          <Field label="Text" htmlFor="wm-text" hint="Latin letters, numbers and common symbols.">
            <Input id="wm-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Size: ${fontSize} pt`}>
              <Slider value={[fontSize]} min={12} max={140} step={2} onValueChange={([v]) => setFontSize(v)} aria-label="Text size" />
            </Field>
            <Field label={`Opacity: ${opacity}%`}>
              <Slider value={[opacity]} min={5} max={100} step={5} onValueChange={([v]) => setOpacity(v)} aria-label="Opacity" />
            </Field>
            <Field label={`Angle: ${angle}°`}>
              <Slider value={[angle]} min={-90} max={90} step={5} onValueChange={([v]) => setAngle(v)} aria-label="Angle" />
            </Field>
            <Field label="Colour" htmlFor="wm-color">
              <input id="wm-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-16 cursor-pointer rounded-md border" />
            </Field>
            <Field label="Layout" htmlFor="wm-layout">
              <Select value={layout} onValueChange={(v) => setLayout(v as "center" | "tiled")}>
                <SelectTrigger id="wm-layout" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="center">Once, in the middle</SelectItem>
                  <SelectItem value="tiled">Repeated across the page</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Pages" htmlFor="wm-pages" hint={count?.count ? `All ${count.count} pages if left empty.` : undefined}>
              <Input id="wm-pages" value={pageList} onChange={(e) => setPageList(e.target.value)} placeholder="All pages, or e.g. 1-3, 5" />
            </Field>
          </div>
        </>
      }
    />
  );
}

// ── Page numbers ──────────────────────────────────────────────────────────────

export function PageNumbersTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [format, setFormat] = useState<PageNumberFormat>("n");
  const [position, setPosition] = useState<PageNumberPosition>("bottom-center");
  const [start, setStart] = useState(1);
  const [fontSize, setFontSize] = useState(11);
  const [skipFirst, setSkipFirst] = useState(false);
  const count = usePageCount(files[0]);
  const run = useToolRun(tool.operation, files);
  const go = () =>
    void run.run(async () => {
      const out = await addPageNumbers(await bytesOf(files[0]), { format, position, start, fontSize, margin: 28, skipFirst, color: "#333333" });
      return { outputs: [{ name: `${baseName(files[0].name)} (numbered).pdf`, blob: pdfBlob(out) }], options: { format, position, start, skipFirst } };
    });
  const total = count?.count ?? 10;
  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple={false}
      run={run}
      canRun={files.length === 1}
      onRun={go}
      runLabel="Add page numbers"
      options={
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Style" htmlFor="pn-format">
            <Select value={format} onValueChange={(v) => setFormat(v as PageNumberFormat)}>
              <SelectTrigger id="pn-format" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["n", "page-n", "n-of-total", "page-n-of-total"] as const).map((f) => (
                  <SelectItem key={f} value={f}>
                    {pageNumberLabel(f, start, total + start - 1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Position" htmlFor="pn-position">
            <Select value={position} onValueChange={(v) => setPosition(v as PageNumberPosition)}>
              <SelectTrigger id="pn-position" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bottom-center">Bottom centre</SelectItem>
                <SelectItem value="bottom-right">Bottom right</SelectItem>
                <SelectItem value="bottom-left">Bottom left</SelectItem>
                <SelectItem value="top-center">Top centre</SelectItem>
                <SelectItem value="top-right">Top right</SelectItem>
                <SelectItem value="top-left">Top left</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="First number" htmlFor="pn-start">
            <Input id="pn-start" type="number" min={0} max={9999} value={start} onChange={(e) => setStart(Math.max(0, Math.min(9999, Number(e.target.value) || 0)))} />
          </Field>
          <Field label={`Size: ${fontSize} pt`}>
            <Slider value={[fontSize]} min={8} max={24} step={1} onValueChange={([v]) => setFontSize(v)} aria-label="Number size" />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={skipFirst} onCheckedChange={(v) => setSkipFirst(v === true)} /> Don&apos;t number the first page (cover)
          </label>
        </div>
      }
    />
  );
}

// ── PDF to images ─────────────────────────────────────────────────────────────

export function PdfToImagesTool({ tool, initial = NO_FILES }: ToolProps) {
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [type, setType] = useState<"image/jpeg" | "image/png">("image/jpeg");
  const [size, setSize] = useState(2000);
  const [pageList, setPageList] = useState("");
  const count = usePageCount(files[0]);
  const run = useToolRun(tool.operation, files);
  let problem: string | null = null;
  let pages: number[] | undefined;
  if (pageList.trim() && count?.count) {
    try {
      pages = parsePageList(pageList, count.count);
    } catch (error) {
      problem = errorMessage(error);
    }
  }
  const go = () =>
    void run.run(async (progress) => {
      const images = await pdfToImages(await bytesOf(files[0]), { type, maxSide: size, pages }, progress);
      const base = baseName(files[0].name);
      const ext = type === "image/png" ? "png" : "jpg";
      const outputs: ToolOutput[] = images.map((img) => ({ name: `${base} - page ${img.page}.${ext}`, blob: img.blob }));
      return { outputs, options: { type: ext, size, pages: outputs.length } };
    });
  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple={false}
      run={run}
      zipName={files[0] ? `${baseName(files[0].name)} (images).zip` : undefined}
      canRun={!problem && !!count?.count}
      onRun={go}
      runLabel="Convert to images"
      options={
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Format" htmlFor="img-type">
            <Select value={type} onValueChange={(v) => setType(v as "image/jpeg" | "image/png")}>
              <SelectTrigger id="img-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="image/jpeg">JPG (smaller)</SelectItem>
                <SelectItem value="image/png">PNG (sharper)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Quality" htmlFor="img-size">
            <Select value={String(size)} onValueChange={(v) => setSize(Number(v))}>
              <SelectTrigger id="img-size" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1200">Screen (1200 px)</SelectItem>
                <SelectItem value="2000">High (2000 px)</SelectItem>
                <SelectItem value="3000">Print (3000 px)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Pages" htmlFor="img-pages">
            <Input id="img-pages" value={pageList} onChange={(e) => setPageList(e.target.value)} placeholder={count?.count ? `All ${count.count}` : "All"} />
          </Field>
          {problem && <p className="text-destructive text-sm sm:col-span-3">{problem}</p>}
        </div>
      }
    />
  );
}

// ── PDF to text ───────────────────────────────────────────────────────────────

export function PdfToTextTool({ tool, initial = NO_FILES }: ToolProps) {
  const userId = useUserId();
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [info, setInfo] = useState<{ empty: boolean; truncated: boolean } | null>(null);
  const [destination, setDestination] = useState<Destination>({ subjectId: null, folderId: null });
  const [saving, setSaving] = useState(false);
  const history = useToolRun(tool.operation, files);

  async function extract() {
    setBusy(true);
    setText(null);
    const started = performance.now();
    try {
      const pdf = await openPdf(await bytesOf(files[0]));
      try {
        const out = await extractText(pdf, { onProgress: (done, total) => setProgress(done / total) });
        setText(out.text);
        setInfo({ empty: !out.text.trim(), truncated: out.truncated });
        const doc = files[0].document;
        if (doc) setDestination({ subjectId: doc.subject_id, folderId: doc.folder_id });
        void history.run(async () => ({
          outputs: [{ name: `${baseName(files[0].name)}.txt`, blob: new Blob([out.text], { type: "text/plain" }) }],
          options: { pages: out.pages, ms: Math.round(performance.now() - started) },
        }));
      } finally {
        closePdf(pdf);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function save() {
    if (text == null) return;
    setSaving(true);
    try {
      await saveGeneratedFile(new Blob([text], { type: "text/plain" }), `${baseName(files[0].name)}.txt`, "text/plain", { userId, ...destination, source: "pdf_tool" });
      toast.success("Saved to Documents");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (text != null) {
    return (
      <div className="grid gap-4">
        {info?.empty ? (
          <Alert>
            <AlertDescription>
              No text was found. This usually means the PDF is a scan or photo of pages, which holds pictures rather than text. Reading text from images (OCR) isn&apos;t available yet.
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {info?.truncated && <p className="text-muted-foreground text-sm">The text was very long, so only the first part is shown.</p>}
            <Textarea value={text} readOnly className="min-h-[50vh] font-mono text-sm" aria-label="Extracted text" />
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() =>
                  void navigator.clipboard.writeText(text).then(
                    () => toast.success("Copied"),
                    () => toast.error("Couldn't copy. Select the text and copy it yourself."),
                  )
                }
              >
                <Copy /> Copy all
              </Button>
              <Button variant="outline" onClick={() => downloadBlob(new Blob([text], { type: "text/plain" }), `${baseName(files[0].name)}.txt`)}>
                <Download /> Download .txt
              </Button>
            </div>
            <div className="bg-card grid gap-3 rounded-xl border p-4">
              <p className="text-sm font-medium">Save as a text file in Documents</p>
              <DestinationSelect value={destination} onChange={setDestination} idPrefix="txt" />
              <div>
                <Button variant="secondary" onClick={() => void save()} disabled={saving}>
                  {saving ? <Spinner /> : <FolderDown />} Save
                </Button>
              </div>
            </div>
          </>
        )}
        <div>
          <Button
            variant="ghost"
            onClick={() => {
              setText(null);
              setFiles([]);
            }}
          >
            Start over
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ToolFrame
      tool={tool}
      files={files}
      setFiles={setFiles}
      multiple={false}
      run={{ ...history, busy, progress, result: null }}
      canRun={files.length === 1}
      onRun={() => void extract()}
      runLabel="Get text"
    />
  );
}
