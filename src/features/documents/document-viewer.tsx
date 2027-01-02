"use client";

import { ArrowLeft, CloudOff, Download, EllipsisVertical, FileType2, Minus, Plus, Sparkles, Star } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { features } from "@/config/features";
import { PdfBookmarkControls } from "@/features/bookmarks/pdf-page-bookmarks";
import { folderHref } from "@/features/subjects/folder-tree";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { kindLabel } from "@/lib/files/file-types";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { formatBytes } from "@/lib/utilities/format";
import { signedUrl, type DocumentSummary } from "@/services/documents";
import { documentHref, useDocumentActions } from "./document-actions";
import { DocumentMenuItems } from "./document-card";
import { DocumentIcon } from "./document-icon";
import { DocumentTextPanel, OcrAction, TranscribeAction } from "./document-text";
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
  if (doc.kind === "audio") return <AudioPreview doc={doc} offline={offline} />;
  return <FilePreview doc={doc} offline={offline} />;
}

function AudioPreview({ doc, offline }: { doc: DocumentSummary; offline: boolean }) {
  return (
    <div>
      <div className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:p-5">
        <DocumentIcon kind="audio" size="lg" className="hidden sm:flex" />
        <div className="min-w-0 flex-1">{offline ? <OfflineAudio doc={doc} /> : <StreamedAudio doc={doc} />}</div>
      </div>
      <DocumentTextPanel
        doc={doc}
        offline={offline}
        source="transcript"
        title="Transcript"
        emptyText="No transcript yet."
        action={(_, hasText) => <TranscribeAction doc={doc} hasText={hasText} />}
      />
    </div>
  );
}

/** Plays straight from private storage through a short-lived link, so long lectures start at once. */
function StreamedAudio({ doc }: { doc: DocumentSummary }) {
  const url = useQuery({ queryKey: qk.signedUrl("documents", doc.storage_path), queryFn: () => signedUrl(getSupabase(), doc.storage_path, 3600), staleTime: 50 * 60_000 });
  if (url.isError) return <p className="text-destructive text-sm">The recording couldn&apos;t be loaded. {errorMessage(url.error)}</p>;
  if (!url.data) return <Skeleton className="h-12" />;
  return <audio controls src={url.data} className="w-full" preload="metadata" />;
}

function OfflineAudio({ doc }: { doc: DocumentSummary }) {
  const blob = useDocumentBlob(doc);
  if (blob.isError) return <p className="text-destructive text-sm">This recording isn&apos;t saved on this device.</p>;
  if (!blob.data) return <Skeleton className="h-12" />;
  return <BlobAudio blob={blob.data} />;
}

function BlobAudio({ blob }: { blob: Blob }) {
  const url = useObjectUrl(blob);
  if (!url) return <Skeleton className="h-12" />;
  return <audio controls src={url} className="w-full" preload="metadata" />;
}

function FilePreview({ doc, offline }: { doc: DocumentSummary; offline: boolean }) {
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
  if (doc.kind === "pdf") {
    // A PDF without a text layer is usually a scan: offer to read it with OCR.
    const needsOcr = doc.text_source === null || doc.text_source === "ocr";
    return (
      <>
        {needsOcr && (
          <div className="-mt-4 mb-4">
            <DocumentTextPanel
              doc={doc}
              offline={offline}
              source="ocr"
              title="Text in this PDF"
              emptyText="This PDF has no text layer (it's probably a scan), so search and AI can't read it yet. OCR reads printed English text on this device."
              action={(store, hasText) => <OcrAction doc={doc} hasText={hasText} store={store} />}
              collapsible
            />
          </div>
        )}
        <PdfPreview blob={blob.data} doc={doc} offline={offline} />
      </>
    );
  }
  if (doc.kind === "image") {
    return (
      <>
        <ImagePreview blob={blob.data} name={doc.name} />
        <DocumentTextPanel
          doc={doc}
          offline={offline}
          source="ocr"
          title="Text in this image"
          emptyText="No text has been read from this image yet. OCR reads printed English text on this device; nothing is uploaded."
          action={(store, hasText) => <OcrAction doc={doc} hasText={hasText} store={store} />}
        />
      </>
    );
  }
  return <TextPreview blob={blob.data} />;
}

const subscribeWidth = (callback: () => void) => {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
};

function scrollToPage(page: number, behavior: ScrollBehavior = "smooth") {
  document.getElementById(`pdf-page-${page}`)?.scrollIntoView({ block: "start", behavior });
}

function PdfPreview({ blob, doc, offline }: { blob: Blob; doc: DocumentSummary; offline: boolean }) {
  const { pdf, error, aspect } = usePdfDocument(blob);
  const container = useRef<HTMLDivElement>(null);
  const viewportWidth = useSyncExternalStore(subscribeWidth, () => window.innerWidth, () => 1024);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(800);
  const [currentPage, setCurrentPage] = useState(1);
  const requestedPage = Number(useSearchParams().get("page")) || 0;
  const numPages = pdf?.numPages ?? 0;

  // The page crossing the middle of the screen counts as the page being read.
  useEffect(() => {
    if (!numPages || !container.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setCurrentPage(Number((hit.target as HTMLElement).dataset.page));
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    container.current.querySelectorAll("[data-page]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [numPages, fitWidth, zoom]);

  // `?page=` (from a bookmark or search) opens the PDF at that page.
  useEffect(() => {
    if (!numPages || requestedPage < 1 || requestedPage > numPages) return;
    const first = requestAnimationFrame(() => scrollToPage(requestedPage, "auto"));
    // Pages above may settle to their real height once drawn; land on the page again.
    const again = window.setTimeout(() => scrollToPage(requestedPage, "auto"), 600);
    return () => {
      cancelAnimationFrame(first);
      window.clearTimeout(again);
    };
  }, [numPages, requestedPage]);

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
        <span className="text-muted-foreground tabular ml-2 text-sm" aria-live="polite">
          {pdf ? (pdf.numPages > 1 ? `Page ${currentPage} of ${pdf.numPages}` : "1 page") : ""}
        </span>
        {pdf && features.bookmarks && !offline && (
          <>
            <span className="bg-border mx-1 h-5 w-px" aria-hidden />
            <PdfBookmarkControls doc={doc} page={currentPage} numPages={pdf.numPages} onJump={(p) => scrollToPage(p)} />
          </>
        )}
      </div>
      <div ref={container} className="bg-muted/60 overflow-x-auto rounded-xl p-2 sm:p-4">
        {!pdf ? (
          <div className="flex h-[60vh] items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="mx-auto flex w-max flex-col items-center gap-3">
            {Array.from({ length: pdf.numPages }, (_, i) => (
              <div key={i} id={`pdf-page-${i + 1}`} data-page={i + 1} className="scroll-mt-32">
                <PdfPageCanvas pdf={pdf} pageNumber={i + 1} width={width} aspect={aspect} eager={i === 0 || i + 1 === requestedPage} />
              </div>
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
