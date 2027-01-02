"use client";

import { CloudOff, FilePenLine, NotebookPen, Plus, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useMoveToTrash, useSubjects } from "@/features/subjects/hooks";
import { MoveDialog, useAllFolders } from "@/features/subjects/move-dialog";
import type { NoteSummary, NoteType } from "@/services/notes";
import { useNotes, useUpdateNoteMeta } from "./hooks";
import { NewNoteDialog } from "./new-note-dialog";
import { NoteCard, type NoteActions } from "./note-card";

type Filter = "all" | "text" | "handwritten" | "favorites";
type Sort = "recent" | "title" | "created";

export function useNoteActions() {
  const updateMeta = useUpdateNoteMeta();
  const trash = useMoveToTrash();
  const [moving, setMoving] = useState<NoteSummary | null>(null);
  const actions: NoteActions = {
    onFavorite: (note) => updateMeta.mutate({ id: note.id, patch: { is_favorite: !note.is_favorite } }),
    onMove: setMoving,
    onTrash: (note) => trash.mutate({ type: "note", id: note.id, name: note.title }),
  };
  const dialog = (
    <MoveDialog
      open={!!moving}
      onOpenChange={(open) => !open && setMoving(null)}
      title={`Move “${moving?.title ?? ""}”`}
      initial={moving?.subject_id ? { subjectId: moving.subject_id, folderId: moving.folder_id } : null}
      allowUnfiled
      onMove={async (target) => {
        if (!moving) return;
        await updateMeta.mutateAsync({ id: moving.id, patch: { subject_id: target?.subjectId ?? null, folder_id: target?.folderId ?? null } });
        toast.success("Note moved");
      }}
    />
  );
  return { actions, dialog };
}

export function NotesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const notes = useNotes();
  const subjects = useSubjects();
  const folders = useAllFolders();
  const { actions, dialog } = useNoteActions();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [creating, setCreating] = useState<NoteType | null>(() => (searchParams.get("new") ? "text" : null));

  // Opened from a quick action (?new=1): show the dialog, then tidy the URL.
  useEffect(() => {
    if (searchParams.get("new")) router.replace("/notes", { scroll: false });
  }, [searchParams, router]);

  const locationOf = useMemo(() => {
    const subjectName = new Map((subjects.data ?? []).map((s) => [s.id, s.name]));
    const folderName = new Map((folders.data ?? []).map((f) => [f.id, f.name]));
    return (note: NoteSummary) => {
      if (!note.subject_id) return null;
      const subject = subjectName.get(note.subject_id);
      const folder = note.folder_id ? folderName.get(note.folder_id) : null;
      return [subject, folder].filter(Boolean).join(" › ") || null;
    };
  }, [subjects.data, folders.data]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = notes.data?.notes ?? [];
    if (filter === "text" || filter === "handwritten") list = list.filter((n) => n.note_type === filter);
    if (filter === "favorites") list = list.filter((n) => n.is_favorite);
    if (q) list = list.filter((n) => `${n.title} ${locationOf(n) ?? ""}`.toLowerCase().includes(q));
    const sorted = [...list];
    if (sort === "title") sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
    if (sort === "created") sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return sorted;
  }, [notes.data, filter, query, sort, locationOf]);

  const offline = notes.data?.offline ?? false;
  const total = notes.data?.notes.length ?? 0;

  return (
    <div>
      <PageHeader
        title="Notes"
        description="Typed and handwritten notes from every subject. Search inside notes with Ctrl + K."
        actions={
          <>
            <Button variant="outline" onClick={() => setCreating("handwritten")} disabled={offline}>
              <NotebookPen /> Handwritten
            </Button>
            <Button onClick={() => setCreating("text")} disabled={offline}>
              <Plus /> New note
            </Button>
          </>
        }
      />

      {offline && (
        <div className="bg-muted text-muted-foreground mb-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <CloudOff className="size-4" /> You&apos;re offline. Showing notes saved on this device.
        </div>
      )}

      {total > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-48">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by title or subject" className="pl-9" aria-label="Filter notes" />
          </div>
          <ToggleGroup type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} variant="outline" size="sm" aria-label="Show">
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="text">Typed</ToggleGroupItem>
            <ToggleGroupItem value="handwritten">Handwritten</ToggleGroupItem>
            <ToggleGroupItem value="favorites">Favourites</ToggleGroupItem>
          </ToggleGroup>
          <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">Recently edited</SelectItem>
              <SelectItem value="created">Newest first</SelectItem>
              <SelectItem value="title">Title A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {notes.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : notes.isError ? (
        <ErrorState error={notes.error} retry={() => void notes.refetch()} />
      ) : total === 0 ? (
        <Empty className="border py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FilePenLine />
            </EmptyMedia>
            <EmptyTitle>No notes yet</EmptyTitle>
            <EmptyDescription>Write typed notes with tables, code and formulas, or handwritten pages with a pen or your finger.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center gap-2">
            <Button onClick={() => setCreating("text")} disabled={offline}>
              <Plus /> New note
            </Button>
            <Button variant="outline" onClick={() => setCreating("handwritten")} disabled={offline}>
              <NotebookPen /> Handwritten
            </Button>
          </EmptyContent>
        </Empty>
      ) : visible.length === 0 ? (
        <p className="text-muted-foreground py-12 text-center text-sm">No notes match.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((note) => (
            <NoteCard key={note.id} note={note} location={locationOf(note)} actions={actions} offline={offline} />
          ))}
        </div>
      )}

      <NewNoteDialog open={!!creating} onOpenChange={(open) => !open && setCreating(null)} initialType={creating ?? "text"} />
      {dialog}
    </div>
  );
}
