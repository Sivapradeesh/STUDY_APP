"use client";

import { CloudOff, FileStack, FileUp, ScanLine, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type DragEvent } from "react";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config/features";
import { useSubjects } from "@/features/subjects/hooks";
import { useAllFolders } from "@/features/subjects/move-dialog";
import { SUPPORTED_LIST, kindLabel } from "@/lib/files/file-types";
import { formatBytes } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import type { DocumentSummary } from "@/services/documents";
import { useDocumentActions } from "./document-actions";
import { DocumentCard } from "./document-card";
import { useDocuments, useStorageUsage } from "./hooks";
import { UploadDialog } from "./upload-dialog";

type Filter = "all" | "pdf" | "word" | "presentation" | "spreadsheet" | "image" | "text" | "audio" | "favorites" | "offline";
type Sort = "newest" | "oldest" | "name" | "size" | "opened";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pdf", label: "PDF" },
  { id: "word", label: "Word" },
  { id: "presentation", label: "PowerPoint" },
  { id: "spreadsheet", label: "Excel" },
  { id: "image", label: "Images" },
  { id: "text", label: "Text" },
  { id: "audio", label: "Audio" },
  { id: "favorites", label: "Favourites" },
  { id: "offline", label: "On this device" },
];

export function useDocumentLocation() {
  const subjects = useSubjects();
  const folders = useAllFolders();
  return useMemo(() => {
    const subjectName = new Map((subjects.data ?? []).map((s) => [s.id, s.name]));
    const folderName = new Map((folders.data ?? []).map((f) => [f.id, f.name]));
    return (doc: Pick<DocumentSummary, "subject_id" | "folder_id">) => {
      if (!doc.subject_id) return null;
      return [subjectName.get(doc.subject_id), doc.folder_id ? folderName.get(doc.folder_id) : null].filter(Boolean).join(" › ") || null;
    };
  }, [subjects.data, folders.data]);
}

export function StorageUsageBar({ className }: { className?: string }) {
  const usage = useStorageUsage();
  if (!usage.data) return <Skeleton className={cn("h-12 rounded-xl", className)} />;
  const { used_bytes, trashed_bytes, quota_bytes, file_count } = usage.data;
  const quota = quota_bytes ?? 524_288_000;
  const percent = Math.min(100, (used_bytes / quota) * 100);
  return (
    <div className={cn("bg-card rounded-xl border px-4 py-3", className)}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">Storage</span>
        <span className="text-muted-foreground tabular">
          {formatBytes(used_bytes)} of {formatBytes(quota)} · {file_count} {file_count === 1 ? "file" : "files"}
          {trashed_bytes > 0 && ` · ${formatBytes(trashed_bytes)} in the recycle bin`}
        </span>
      </div>
      <Progress value={percent} className={cn("h-2", percent > 90 && "[&>div]:bg-destructive")} aria-label={`${Math.round(percent)}% of storage used`} />
    </div>
  );
}

export function DocumentsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const documents = useDocuments();
  const locationOf = useDocumentLocation();
  const { actions, dialogs } = useDocumentActions();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [uploadOpen, setUploadOpen] = useState(() => !!searchParams.get("upload"));
  const [dropped, setDropped] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (searchParams.get("upload")) router.replace("/documents", { scroll: false });
  }, [searchParams, router]);

  const all = useMemo(() => documents.data?.documents ?? [], [documents.data]);
  const offline = documents.data?.offline ?? false;

  const recent = useMemo(
    () =>
      all
        .filter((d) => d.last_opened_at)
        .sort((a, b) => (b.last_opened_at ?? "").localeCompare(a.last_opened_at ?? ""))
        .slice(0, 4),
    [all],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = all;
    if (filter === "favorites") list = list.filter((d) => d.is_favorite);
    else if (filter === "offline") list = list.filter((d) => actions.isOffline(d));
    else if (filter !== "all") list = list.filter((d) => d.kind === filter);
    if (q) list = list.filter((d) => `${d.name} ${locationOf(d) ?? ""} ${kindLabel(d.kind)}`.toLowerCase().includes(q));
    const sorted = [...list];
    switch (sort) {
      case "oldest":
        sorted.sort((a, b) => a.created_at.localeCompare(b.created_at));
        break;
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        break;
      case "size":
        sorted.sort((a, b) => b.size_bytes - a.size_bytes);
        break;
      case "opened":
        sorted.sort((a, b) => (b.last_opened_at ?? "").localeCompare(a.last_opened_at ?? ""));
        break;
    }
    return sorted;
    // actions.isOffline depends on the offline-id query, which is part of `actions`.
  }, [all, filter, query, sort, locationOf, actions]);

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (offline || !event.dataTransfer.files.length) return;
    setDropped(Array.from(event.dataTransfer.files));
    setUploadOpen(true);
  }

  return (
    <div
      onDragOver={(e) => {
        if (offline || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
      className="relative min-h-[60vh]"
    >
      <PageHeader
        title="Documents"
        description="Every file from every subject. Search inside PDFs and text files with Ctrl + K."
        actions={
          <>
            {features.scanner && (
              <Button variant="outline" asChild>
                <Link href="/scan">
                  <ScanLine /> Scan
                </Link>
              </Button>
            )}
            {features.pdfTools && (
              <Button variant="outline" asChild>
                <Link href="/pdf-tools">
                  <FileStack /> PDF tools
                </Link>
              </Button>
            )}
            <Button onClick={() => setUploadOpen(true)} disabled={offline}>
              <FileUp /> Upload
            </Button>
          </>
        }
      />

      {offline ? (
        <div className="bg-muted text-muted-foreground mb-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <CloudOff className="size-4" /> You&apos;re offline. Showing files kept on this device.
        </div>
      ) : (
        <StorageUsageBar className="mb-5" />
      )}

      {!offline && recent.length > 0 && filter === "all" && !query && (
        <section className="mb-6" aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="text-muted-foreground mb-3 text-sm font-semibold tracking-wide uppercase">
            Recently opened
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {recent.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} actions={actions} dateField="last_opened_at" />
            ))}
          </div>
        </section>
      )}

      {all.length > 0 && (
        <div className="mb-4 grid gap-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by name, subject or type" className="pl-9" aria-label="Filter documents" />
            </div>
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger className="w-full sm:w-48" aria-label="Sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
                <SelectItem value="opened">Recently opened</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
                <SelectItem value="size">Largest first</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <Button key={f.id} size="sm" variant={filter === f.id ? "default" : "outline"} className="h-8 shrink-0 rounded-full" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}>
                {f.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      {documents.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : documents.isError ? (
        <ErrorState error={documents.error} retry={() => void documents.refetch()} />
      ) : all.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileUp />
            </EmptyMedia>
            <EmptyTitle>{offline ? "No files on this device" : "No documents yet"}</EmptyTitle>
            <EmptyDescription>
              {offline ? "Choose “Keep offline on this device” on a file to read it without a connection." : `Upload ${SUPPORTED_LIST}, or drop files anywhere on this page.`}
            </EmptyDescription>
          </EmptyHeader>
          {!offline && (
            <EmptyContent>
              <Button onClick={() => setUploadOpen(true)}>
                <FileUp /> Upload files
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : visible.length === 0 ? (
        <p className="text-muted-foreground py-10 text-center text-sm">No files match.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((doc) => (
            <DocumentCard key={doc.id} doc={doc} location={locationOf(doc)} actions={actions} offline={offline} dateField={sort === "opened" ? "last_opened_at" : "created_at"} />
          ))}
        </div>
      )}

      {dragging && (
        <div className="border-primary bg-primary/5 pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed">
          <p className="bg-background rounded-lg px-4 py-2 text-sm font-medium shadow">Drop to upload</p>
        </div>
      )}

      <UploadDialog
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          if (!open) setDropped([]);
        }}
        initialFiles={dropped}
      />
      {dialogs}
    </div>
  );
}
