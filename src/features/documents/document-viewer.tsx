"use client";

import { ArrowLeft, CloudOff, Download, EllipsisVertical, FileType2, Minus, Plus, Sparkles, Star } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { features } from "@/config/features";
import { folderHref } from "@/features/subjects/folder-tree";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { kindLabel } from "@/lib/files/file-types";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { formatBytes } from "@/lib/utilities/format";
import type { DocumentSummary } from "@/services/documents";
import { documentHref, useDocumentActions } from "./document-actions";
import { DocumentMenuItems } from "./document-card";
import { DocumentIcon } from "./document-icon";
import { useDocument, useDocumentBlob, useMarkOpened } from "./hooks";
import { PdfPageCanvas, usePdfDocument } from "./pdf-canvas";
import { useDocumentLocation } from "./documents-page";

export function DocumentViewerRoute() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const query = useDocument(id);
  const doc = query.data?.document;
  const offline = query.data?.offline ?? false;
  useMarkOpened(doc, offline);
  useDocumentTitle(doc?.name ?? "Document");
  const { actions, dialogs } = useDocumentActions({ onTrashed: () => router.push("/documents") });
  const locationOf = useDocumentLocation();

  if (!id) return <Missing text="No document was chosen." />;
  if (query.isPending) return <Skeleton className="h-[70vh] rounded-xl" />;
  if (query.isError) return <ErrorState error={query.error} retry={() => void query.refetch()} />;
  if (!doc) return <Missing text={offline ? "This file isn't saved on this device." : "This document doesn't exist or was moved to the recycle bin."} />;

  const location = locationOf(doc);
  return (
    <div className="-mx-1">
      <div className="mb-4 flex items-start gap-3">
        <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
          <Link href={doc.subject_id ? folderHref(doc.subject_id, doc.folder_id) : "/documents"} aria-label="Back">
            <ArrowLeft />
          </Link>
        </Button>
        <DocumentIcon kind={doc.kind} className="hidden sm:flex" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold" title={doc.name}>
            {doc.name}
          </h1>
          <p className="text-muted-foreground truncate text-xs">
            {[location, kindLabel(doc.kind), formatBytes(doc.size_bytes), doc.page_count ? `${doc.page_count} ${doc.page_count === 1 ? "page" : "pages"}` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!offline && (
          <Button variant="ghost" size="icon" onClick={() => actions.favorite(doc)} aria-label={doc.is_favorite ? "Remove from favourites" : "Add to favourites"} aria-pressed={doc.is_favorite}>
            <Star className={doc.is_favorite ? "fill-amber-400 text-amber-400" : undefined} />
          </Button>
        )}
        {features.ai && !offline && doc.text_source && (
          <Button variant="outline" asChild>
            <Link href={`/ai?documentId=${doc.id}${doc.subject_id ? `&subjectId=${doc.subject_id}` : ""}`}>
              <Sparkles /> <span className="hidden sm:inline">Ask AI</span>
            </Link>
          </Button>
        )}
        <Button variant="outline" className="hidden sm:inline-flex" onClick={() => actions.download(doc)} disabled={offline && !actions.isOffline(doc)}>
          <Download /> Download
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="More actions">
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DocumentMenuItems doc={doc} actions={actions} offline={offline} />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {offline && (
        <div className="bg-muted text-muted-foreground mb-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <CloudOff className="size-4" /> Offline copy on this device.
        </div>
      )}
      <Preview doc={doc} offline={offline} />
      {dialogs}
    </div>
  );
}

function Missing({ text }: { text: string }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-muted-foreground mb-4">{text}</p>
      <Button asChild>
        <Link href="/documents">Go to Documents</Link>
      </Button>
    </div>
  );
}

function Preview({ doc, offline }: { doc: DocumentSummary; offline: boolean }) {
  const previewable = doc.kind === "pdf" || doc.kind === "image" || doc.kind === "text";
  const blob = useDocumentBlob(previewable ? doc : null);
  if (!previewable) return <OfficePreview doc={doc} offline={offline} />;
  if (blob.isPending) return <Skeleton className="h-[70vh] rounded-xl" />;
  if (blob.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>The file couldn&apos;t be loaded</AlertTitle>
        <AlertDescription>{errorMessage(blob.error)}</AlertDescription>
      </Alert>
    );
  }
  if (doc.kind === "pdf") return <PdfPreview blob={blob.data} />;
  if (doc.kind === "image") return <ImagePreview blob={blob.data} name={doc.name} />;
  return <TextPreview blob={blob.data} />;
}

const subscribeWidth = (callback: () => void) => {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
};

function PdfPreview({ blob }: { blob: Blob }) {
  const { pdf, error, aspect } = usePdfDocument(blob);
  const container = useRef<HTMLDivElement>(null);
  const viewportWidth = useSyncExternalStore(subscribeWidth, () => window.innerWidth, () => 1024);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(800);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setFitWidth(Math.max(240, Math.min(el.clientWidth - 16, 900))));
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewportWidth]);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>This PDF can&apos;t be shown</AlertTitle>
        <AlertDescription>{error} You can still download it.</AlertDescription>
      </Alert>
    );
  }
  const width = Math.round(fitWidth * zoom);
  return (
    <div className="relative">
      <div className="bg-background/90 sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-10 mb-3 flex items-center justify-center gap-2 rounded-lg border px-2 py-1.5 backdrop-blur">
        <Button variant="ghost" size="icon-sm" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} disabled={zoom <= 0.5} aria-label="Zoom out">
          <Minus />
        </Button>
        <button type="button" className="tabular w-14 text-center text-sm" onClick={() => setZoom(1)} aria-label="Fit to width">
          {Math.round(zoom * 100)}%
        </button>
        <Button variant="ghost" size="icon-sm" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} disabled={zoom >= 3} aria-label="Zoom in">
          <Plus />
        </Button>
        <span className="text-muted-foreground ml-2 text-sm">{pdf ? `${pdf.numPages} ${pdf.numPages === 1 ? "page" : "pages"}` : ""}</span>
      </div>
      <div ref={container} className="bg-muted/60 overflow-x-auto rounded-xl p-2 sm:p-4">
        {!pdf ? (
          <div className="flex h-[60vh] items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="mx-auto flex w-max flex-col items-center gap-3">
            {Array.from({ length: pdf.numPages }, (_, i) => (
              <PdfPageCanvas key={i} pdf={pdf} pageNumber={i + 1} width={width} aspect={aspect} eager={i === 0} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function useObjectUrl(blob: Blob) {
  const [url, setUrl] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    // Created in the effect so it can be revoked on cleanup.
    queueMicrotask(() => setUrl({ blob, url: next }));
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url?.blob === blob ? url.url : null;
}

function ImagePreview({ blob, name }: { blob: Blob; name: string }) {
  const url = useObjectUrl(blob);
  if (!url) return <Skeleton className="h-[60vh] rounded-xl" />;
  return (
    <div className="bg-muted/60 flex justify-center rounded-xl p-2 sm:p-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- a private file from the user's device, not an optimisable public image */}
      <img src={url} alt={name} className="max-h-[80vh] max-w-full rounded object-contain shadow-sm" />
    </div>
  );
}

function TextPreview({ blob }: { blob: Blob }) {
  const [text, setText] = useState<{ blob: Blob; value: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void blob
      .slice(0, 2_000_000)
      .text()
      .then((value) => !cancelled && setText({ blob, value }));
    return () => {
      cancelled = true;
    };
  }, [blob]);
  if (text?.blob !== blob) return <Skeleton className="h-[60vh] rounded-xl" />;
  return (
    <pre className="bg-card max-h-[80vh] overflow-auto rounded-xl border p-4 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
      {text.value}
      {blob.size > 2_000_000 && "\n\n… (Only the first 2 MB is shown. Download the file to see all of it.)"}
    </pre>
  );
}

type ConvertStatus = { configured: boolean; provider: string | null; targets: string[] };

export function useConvertStatus() {
  const [status, setStatus] = useState<ConvertStatus | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/convert", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { configured: false, provider: null, targets: [] }))
      .then((s: ConvertStatus) => !cancelled && setStatus(s))
      .catch(() => !cancelled && setStatus({ configured: false, provider: null, targets: [] }));
    return () => {
      cancelled = true;
    };
  }, []);
  return status;
}

/** Calls the server converter for a stored document. Returns the new document's id. */
export async function convertStoredDocument(documentId: string, target: "pdf" | "docx" | "pptx"): Promise<{ id: string; name: string }> {
  const { data } = await getSupabase().auth.getSession();
  const response = await fetch("/api/convert", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify({ documentId, target }),
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string; document?: { id: string; name: string } };
  if (!response.ok || !body.document) throw new Error(body.error ?? "The conversion failed.");
  return body.document;
}

function OfficePreview({ doc, offline }: { doc: DocumentSummary; offline: boolean }) {
  const router = useRouter();
  const status = useConvertStatus();
  const [busy, setBusy] = useState(false);
  const canConvert = !offline && status?.configured && status.targets.includes("pdf");

  async function convert() {
    setBusy(true);
    try {
      const result = await convertStoredDocument(doc.id, "pdf");
      toast.success("PDF created", { description: result.name });
      router.push(documentHref(result.id));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-card flex flex-col items-center gap-4 rounded-xl border px-6 py-14 text-center">
      <DocumentIcon kind={doc.kind} size="lg" />
      <div>
        <p className="font-medium">{kindLabel(doc.kind)} files can&apos;t be shown in the browser</p>
        <p className="text-muted-foreground mt-1 max-w-md text-sm">
          Download it to open in Word, PowerPoint or Excel (or Google Docs, LibreOffice).
          {canConvert ? " Or turn it into a PDF to read it here." : ""}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {canConvert && (
          <Button onClick={() => void convert()} disabled={busy}>
            {busy ? <Spinner /> : <FileType2 />} Convert to PDF
          </Button>
        )}
      </div>
      {!offline && status && !status.configured && (
        <p className="text-muted-foreground max-w-md text-xs">Converting Office files to PDF needs a conversion service, which hasn&apos;t been set up on this server yet.</p>
      )}
    </div>
  );
}
