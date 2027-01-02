"use client";

import { BookMarked, Ellipsis, ExternalLink, FileText, Globe, Pencil, Play, Plus, Search, Trash2, MonitorPlay } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useDocuments } from "@/features/documents/hooks";
import { useSubjects } from "@/features/subjects/hooks";
import { formatStart, siteName, youTubeEmbedUrl, youTubeThumbnail, youTubeWatchUrl } from "@/lib/bookmarks/links";
import { cn } from "@/lib/utils";
import type { Bookmark } from "@/services/bookmarks";
import { BookmarkDialog } from "./bookmark-dialog";
import { useBookmarks, useDeleteBookmark } from "./hooks";

type KindFilter = "all" | "website" | "youtube" | "pdf_page";
const ALL = "__all__";

export function BookmarksRoute() {
  const highlight = useSearchParams().get("id");
  const bookmarks = useBookmarks();
  const documents = useDocuments();
  const { data: subjects = [] } = useSubjects();
  const remove = useDeleteBookmark();
  const [kind, setKind] = useState<KindFilter>("all");
  const [subject, setSubject] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Bookmark | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Bookmark | null>(null);
  const [playing, setPlaying] = useState<Bookmark | null>(null);

  const docOf = useMemo(() => new Map((documents.data?.documents ?? []).map((d) => [d.id, d])), [documents.data]);
  const subjectOf = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const q = query.trim().toLowerCase();
  const shown = (bookmarks.data ?? []).filter(
    (b) =>
      (kind === "all" || b.kind === kind) &&
      (subject === ALL || b.subject_id === subject) &&
      (!q || [b.title, b.note, b.url, b.document_id ? docOf.get(b.document_id)?.name : null].some((t) => t?.toLowerCase().includes(q))),
  );

  useEffect(() => {
    if (!highlight || !bookmarks.data) return;
    document.getElementById(`bookmark-${highlight}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlight, bookmarks.data]);

  const counts = { website: 0, youtube: 0, pdf_page: 0 } as Record<string, number>;
  for (const b of bookmarks.data ?? []) counts[b.kind] = (counts[b.kind] ?? 0) + 1;

  return (
    <div>
      <PageHeader
        title="Bookmarks"
        description="Websites, YouTube videos (from the right second) and pages in your PDFs, kept in one place."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus /> Add bookmark
          </Button>
        }
      />

      {bookmarks.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : bookmarks.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
          Your bookmarks couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => bookmarks.refetch()}>
            Try again
          </Button>
        </div>
      ) : !bookmarks.data?.length ? (
        <Empty className="rounded-2xl border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookMarked />
            </EmptyMedia>
            <EmptyTitle>No bookmarks yet</EmptyTitle>
            <EmptyDescription>Save a useful website or lecture video here. To bookmark a page in a PDF, open it in Documents and use the bookmark button.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setAdding(true)}>
              <Plus /> Add bookmark
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => v && setKind(v as KindFilter)} aria-label="Bookmark type">
              <ToggleGroupItem value="all">All</ToggleGroupItem>
              <ToggleGroupItem value="website">Websites ({counts.website})</ToggleGroupItem>
              <ToggleGroupItem value="youtube">YouTube ({counts.youtube})</ToggleGroupItem>
              <ToggleGroupItem value="pdf_page">PDF pages ({counts.pdf_page})</ToggleGroupItem>
            </ToggleGroup>
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger className="w-44" aria-label="Subject">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All subjects</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative min-w-48 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search bookmarks" className="pl-9" aria-label="Search bookmarks" />
            </div>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((b) => (
              <BookmarkCard
                key={b.id}
                bookmark={b}
                highlighted={b.id === highlight}
                subjectName={b.subject_id ? subjectOf.get(b.subject_id) : undefined}
                documentName={b.document_id ? (docOf.get(b.document_id)?.name ?? null) : undefined}
                documentsLoaded={!documents.isPending}
                onPlay={() => setPlaying(b)}
                onEdit={() => setEditing(b)}
                onDelete={() => setDeleting(b)}
              />
            ))}
          </ul>
          {!shown.length && <p className="text-sm text-muted-foreground">No bookmarks match these filters.</p>}
        </div>
      )}

      <BookmarkDialog open={adding} onOpenChange={setAdding} />
      <BookmarkDialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)} bookmark={editing} />
      <Dialog open={!!playing} onOpenChange={(open) => !open && setPlaying(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="pr-6">{playing?.title}</DialogTitle>
            <DialogDescription>Played with YouTube&apos;s privacy-enhanced player.</DialogDescription>
          </DialogHeader>
          {playing?.youtube_video_id && (
            <div className="aspect-video overflow-hidden rounded-lg bg-black">
              <iframe
                src={youTubeEmbedUrl(playing.youtube_video_id, playing.start_seconds)}
                title={playing.title}
                className="size-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this bookmark?"
        description="Only the bookmark is deleted, not the website, video or document."
        confirmLabel="Delete bookmark"
        destructive
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id).then(() => toast.success("Bookmark deleted")) : undefined)}
      />
    </div>
  );
}

function BookmarkCard({
  bookmark: b,
  highlighted,
  subjectName,
  documentName,
  documentsLoaded,
  onPlay,
  onEdit,
  onDelete,
}: {
  bookmark: Bookmark;
  highlighted: boolean;
  subjectName?: string;
  documentName?: string | null;
  documentsLoaded: boolean;
  onPlay: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const Icon = b.kind === "youtube" ? MonitorPlay : b.kind === "pdf_page" ? FileText : Globe;
  return (
    <li id={`bookmark-${b.id}`} className={cn("flex flex-col overflow-hidden rounded-2xl border bg-card shadow-soft", highlighted && "ring-2 ring-primary")}>
      {b.kind === "youtube" && b.youtube_video_id && (
        <button type="button" onClick={onPlay} className="group relative aspect-video bg-muted" aria-label={`Play ${b.title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, allowed by the content policy */}
          <img src={youTubeThumbnail(b.youtube_video_id)} alt="" className="size-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
          <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
            <span className="flex size-12 items-center justify-center rounded-full bg-white/90 text-black shadow">
              <Play className="size-5 fill-current" aria-hidden />
            </span>
          </span>
          {b.start_seconds ? <span className="absolute right-2 bottom-2 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white">from {formatStart(b.start_seconds)}</span> : null}
        </button>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start gap-2">
          <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-medium">{b.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {b.kind === "pdf_page"
                ? documentName === null && documentsLoaded
                  ? `Page ${b.page_number} · document no longer available`
                  : `${documentName ?? "PDF"} · page ${b.page_number}`
                : b.url
                  ? siteName(b.url)
                  : ""}
            </p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="-mt-1 -mr-2 size-8 shrink-0" aria-label="Bookmark actions">
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {b.note && <p className="line-clamp-3 text-sm whitespace-pre-wrap text-muted-foreground">{b.note}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {subjectName && <Badge variant="secondary">{subjectName}</Badge>}
          <span className="flex-1" />
          {b.kind === "pdf_page" ? (
            documentName !== null && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/documents/view?id=${b.document_id}&page=${b.page_number}`}>
                  <FileText /> Open page
                </Link>
              </Button>
            )
          ) : (
            <Button asChild size="sm" variant="outline">
              <a href={b.kind === "youtube" && b.youtube_video_id ? youTubeWatchUrl(b.youtube_video_id, b.start_seconds) : (b.url ?? "#")} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open
              </a>
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
