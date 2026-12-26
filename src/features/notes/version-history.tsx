"use client";

import "katex/dist/katex.min.css";

import { useQuery } from "@tanstack/react-query";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { ArrowLeft, History, RotateCcw } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useTimeZone } from "@/hooks/use-profile";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { getVersion, type Note } from "@/services/notes";
import { noteExtensions } from "./editor/extensions";
import { useNoteVersions, useRestoreVersion, useSnapshotNote } from "./hooks";

const REASON: Record<string, string> = {
  auto: "Saved automatically",
  manual: "Saved by you",
  restore: "Before a restore",
  conflict: "Copy from another device",
};

function when(iso: string, zone: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(iso));
}

export function VersionHistory({
  note,
  open,
  onOpenChange,
  beforeRestore,
  onRestored,
}: {
  note: Note;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Saves pending edits first, so the current state is kept in history. */
  beforeRestore: () => Promise<void>;
  onRestored: () => void;
}) {
  const zone = useTimeZone();
  const versions = useNoteVersions(note.id, open);
  const snapshot = useSnapshotNote();
  const restore = useRestoreVersion();
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        onOpenChange(value);
        if (!value) setSelected(null);
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <History className="size-4" /> Version history
          </SheetTitle>
          <SheetDescription>
            A version is kept every 10 minutes while you edit, before each restore, and whenever another device&apos;s copy is replaced. The latest 50 are kept.
          </SheetDescription>
        </SheetHeader>

        {selected ? (
          <VersionPreview
            id={selected}
            zone={zone}
            noteType={note.note_type}
            onBack={() => setSelected(null)}
            onRestore={() => setConfirmId(selected)}
          />
        ) : (
          <>
            <div className="border-b p-4">
              <Button
                variant="outline"
                size="sm"
                disabled={snapshot.isPending}
                onClick={async () => {
                  await beforeRestore();
                  snapshot.mutate(note.id);
                }}
              >
                {snapshot.isPending && <Spinner />} Save a version now
              </Button>
            </div>
            <ScrollArea className="min-h-0 flex-1">
              <div className="p-2">
                {versions.isPending ? (
                  Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="m-2 h-14" />)
                ) : versions.isError ? (
                  <p className="text-destructive p-4 text-sm">{errorMessage(versions.error)}</p>
                ) : versions.data.length === 0 ? (
                  <p className="text-muted-foreground p-4 text-sm">No earlier versions yet. They appear as you keep editing.</p>
                ) : (
                  versions.data.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelected(v.id)}
                      className="hover:bg-accent flex w-full flex-col items-start gap-1 rounded-lg p-3 text-left"
                    >
                      <span className="text-sm font-medium">{when(v.created_at, zone)}</span>
                      <span className="text-muted-foreground flex items-center gap-2 text-xs">
                        <Badge variant={v.reason === "conflict" ? "secondary" : "outline"}>{REASON[v.reason] ?? v.reason}</Badge>
                        <span className="truncate">{v.title}</span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </>
        )}

        <ConfirmDialog
          open={!!confirmId}
          onOpenChange={(value) => !value && setConfirmId(null)}
          title="Restore this version?"
          description="The note goes back to this version. What it holds now is kept in the history, so you can undo this."
          confirmLabel="Restore"
          onConfirm={async () => {
            if (!confirmId) return;
            await beforeRestore();
            await restore.mutateAsync({ versionId: confirmId, noteId: note.id });
            setConfirmId(null);
            setSelected(null);
            onOpenChange(false);
            onRestored();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function VersionPreview({
  id,
  zone,
  noteType,
  onBack,
  onRestore,
}: {
  id: string;
  zone: string;
  noteType: string;
  onBack: () => void;
  onRestore: () => void;
}) {
  const version = useQuery({ queryKey: ["note-version", id], queryFn: () => getVersion(getSupabase(), id) });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b p-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft /> All versions
        </Button>
        <Button size="sm" onClick={onRestore} disabled={!version.data}>
          <RotateCcw /> Restore
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="p-4">
          {version.isPending ? (
            <Skeleton className="h-40" />
          ) : !version.data ? (
            <p className="text-muted-foreground text-sm">This version is no longer available.</p>
          ) : (
            <>
              <p className="text-muted-foreground mb-1 text-xs">{when(version.data.created_at, zone)}</p>
              <h2 className="mb-3 text-lg font-semibold">{version.data.title}</h2>
              {noteType === "handwritten" ? (
                <p className="text-muted-foreground text-sm">
                  {Array.isArray(version.data.pages) ? version.data.pages.length : 0} handwritten page(s). Restore to see them.
                </p>
              ) : (
                <ReadOnlyContent content={version.data.content as JSONContent | null} />
              )}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function ReadOnlyContent({ content }: { content: JSONContent | null }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: noteExtensions({ onMathClick: () => undefined }),
    content: content ?? "",
  });
  if (!content) return <p className="text-muted-foreground text-sm">This version is empty.</p>;
  return (
    <div className="pulsera-prose">
      <EditorContent editor={editor} />
    </div>
  );
}
