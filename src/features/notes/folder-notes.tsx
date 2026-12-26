"use client";

import { NotebookPen, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { NoteType } from "@/services/notes";
import { useNotes } from "./hooks";
import { NewNoteDialog } from "./new-note-dialog";
import { NoteCard } from "./note-card";
import { useNoteActions } from "./notes-page";

/** The notes kept directly in a subject or folder, shown in the subject workspace. */
export function FolderNotes({ subjectId, folderId }: { subjectId: string; folderId: string | null }) {
  const notes = useNotes({ subjectId, folderId });
  const { actions, dialog } = useNoteActions();
  const [creating, setCreating] = useState<NoteType | null>(null);
  const list = notes.data?.notes ?? [];
  const offline = notes.data?.offline ?? false;

  return (
    <section aria-labelledby="notes-heading">
      <div className="mb-3 flex items-center gap-2">
        <h2 id="notes-heading" className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
          Notes
        </h2>
        <span className="tabular text-muted-foreground text-xs">{list.length}</span>
        <div className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setCreating("handwritten")} disabled={offline}>
            <NotebookPen /> Handwritten
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCreating("text")} disabled={offline}>
            <Plus /> New note
          </Button>
        </div>
      </div>
      {notes.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
      ) : list.length === 0 ? (
        <button
          type="button"
          onClick={() => setCreating("text")}
          disabled={offline}
          className="text-muted-foreground hover:bg-muted/50 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-6 text-sm transition-colors"
        >
          <Plus className="size-4" /> Write the first note here
        </button>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((note) => (
            <NoteCard key={note.id} note={note} actions={actions} offline={offline} />
          ))}
        </div>
      )}
      <NewNoteDialog open={!!creating} onOpenChange={(open) => !open && setCreating(null)} subjectId={subjectId} folderId={folderId} initialType={creating ?? "text"} />
      {dialog}
    </section>
  );
}
