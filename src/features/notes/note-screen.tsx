"use client";

import type { Editor } from "@tiptap/react";
import {
  ArrowLeft,
  CloudOff,
  Download,
  EllipsisVertical,
  FileText,
  FolderInput,
  History,
  Printer,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  TriangleAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/common/error-state";
import { features } from "@/config/features";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { folderHref } from "@/features/subjects/folder-tree";
import { useMoveToTrash, useSubjects } from "@/features/subjects/hooks";
import { MoveDialog, useAllFolders } from "@/features/subjects/move-dialog";
import { pathTo } from "@/features/subjects/folder-utils";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { getSupabase } from "@/lib/supabase/client";
import { pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import type { Note } from "@/services/notes";
import { TextNoteEditor } from "./editor/text-note-editor";
import { exportHtml, exportText, printNote } from "./export";
import { useNote, useUpdateNoteMeta, type LoadedNote } from "./hooks";
import { NotebookEditor, type NotebookHandle } from "./notebook/notebook-editor";
import { useNoteAutosave, type SaveState } from "./use-autosave";
import { useReadAloud } from "./use-read-aloud";
import { VersionHistory } from "./version-history";

export function NoteScreenRoute() {
  const id = useSearchParams().get("id");
  const query = useNote(id);
  const [reloadKey, setReloadKey] = useState(0);

  if (!id) return <NoteNotFound />;
  if (query.isPending) return <NoteSkeleton />;
  if (query.isError) return <ErrorState error={query.error} retry={() => void query.refetch()} homeHref="/notes" />;
  if (!query.data) return <NoteNotFound />;

  return (
    <NoteWorkspace
      key={`${query.data.note.id}:${reloadKey}`}
      loaded={query.data}
      reload={async () => {
        await query.refetch();
        setReloadKey((k) => k + 1);
      }}
    />
  );
}

function NoteSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 py-4" aria-busy="true">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function NoteNotFound() {
  return (
    <Empty className="py-24">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileText />
        </EmptyMedia>
        <EmptyTitle>Note not found</EmptyTitle>
        <EmptyDescription>It may have been moved to the recycle bin, or it hasn&apos;t been opened on this device while offline.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link href="/notes">All notes</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function SaveIndicator({ state, offline, retry }: { state: SaveState; offline: boolean; retry: () => void }) {
  if (state === "error") {
    return (
      <Button variant="ghost" size="sm" className="text-destructive" onClick={retry}>
        <TriangleAlert /> Not saved · Retry
      </Button>
    );
  }
  if (state === "offline" || (offline && state === "saved")) {
    return (
      <span className="text-muted-foreground flex items-center gap-1.5 text-xs" title="Your edits are kept on this device and saved to your account when you're back online.">
        <CloudOff className="size-3.5" /> Offline · saved on this device
      </span>
    );
  }
  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-xs" aria-live="polite">
      {state === "saving" && <Spinner className="size-3" />}
      {state === "saved" ? "Saved" : state === "saving" ? "Saving…" : "Editing…"}
    </span>
  );
}

function NoteWorkspace({ loaded, reload }: { loaded: LoadedNote; reload: () => Promise<void> }) {
  const router = useRouter();
  const note = loaded.note;
  const [title, setTitle] = useState(note.title);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [remoteChanged, setRemoteChanged] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [words, setWords] = useState(note.word_count);
  const editorRef = useRef<Editor | null>(null);
  const notebookRef = useRef<NotebookHandle | null>(null);
  const subjects = useSubjects();
  const folders = useAllFolders();
  const updateMeta = useUpdateNoteMeta();
  const trash = useMoveToTrash();
  const readAloud = useReadAloud();
  const isText = note.note_type === "text";

  useDocumentTitle(title || "Untitled note");

  const onConflict = useCallback(() => {
    toast.info("This note was also changed on another device", {
      description: "That version is kept in the version history.",
      duration: 10_000,
      action: { label: "Open history", onClick: () => setHistoryOpen(true) },
    });
  }, []);
  const autosave = useNoteAutosave(note, onConflict);

  // Notice edits made on another device while this one sat in the background.
  const stateRef = useRef(autosave.state);
  useEffect(() => {
    stateRef.current = autosave.state;
  }, [autosave.state]);
  useEffect(() => {
    if (!isText) return;
    async function check() {
      if (document.visibilityState !== "visible" || stateRef.current !== "saved") return;
      const { data } = await getSupabase().from("notes").select("version").eq("id", note.id).maybeSingle();
      const local = await import("@/lib/offline/note-sync").then((m) => m.getLocalNote(note.id));
      const base = local?.baseVersion ?? note.version;
      if (data && data.version > base && !local?.dirty) setRemoteChanged(true);
    }
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [isText, note.id, note.version]);

  const subject = subjects.data?.find((s) => s.id === note.subject_id) ?? null;
  const folderPath = useMemo(
    () => (note.folder_id && folders.data ? pathTo(folders.data.filter((f) => f.subject_id === note.subject_id), note.folder_id) : []),
    [folders.data, note.folder_id, note.subject_id],
  );
  const backHref = note.subject_id ? folderHref(note.subject_id, note.folder_id) : "/notes";

  function changeTitle(value: string) {
    setTitle(value);
    if (!isText) autosave.change({ title: value, content: null, contentText: "", wordCount: 0 });
  }

  const flushAll = useCallback(async () => {
    await autosave.flush();
    await notebookRef.current?.flush();
  }, [autosave]);

  async function runExport(kind: "html" | "print" | "text" | "pdf" | "png") {
    try {
      setBusy(kind);
      const root = editorRef.current?.view.dom as HTMLElement | undefined;
      if (kind === "html" && root) await exportHtml(root, title);
      else if (kind === "print" && root) printNote(root, title);
      else if (kind === "text" && editorRef.current) exportText(editorRef.current.getText({ blockSeparator: "\n" }), title);
      else if (kind === "pdf" || kind === "png") {
        const result = kind === "pdf" ? await notebookRef.current?.exportPdf(title) : await notebookRef.current?.exportPng(title);
        const missing = result?.missingPictures ?? 0;
        if (missing > 0) {
          toast.warning(`${pluralize(missing, "picture")} couldn't be loaded, so ${missing === 1 ? "it's" : "they're"} not in the export.`, {
            description: "Check your connection and export again.",
          });
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="-mx-4 -mt-4 flex min-h-full flex-col sm:-mx-6 lg:-mx-8">
      <div className="flex items-center gap-2 border-b px-3 py-2 sm:px-4">
        <Button variant="ghost" size="icon-sm" asChild>
          <Link href={backHref} aria-label="Back">
            <ArrowLeft />
          </Link>
        </Button>
        <nav aria-label="Location" className="text-muted-foreground flex min-w-0 flex-1 items-center gap-1 truncate text-sm">
          {subject ? (
            <>
              <Link href={folderHref(subject.id, null)} className="hover:text-foreground truncate">
                {subject.name}
              </Link>
              {folderPath.map((f) => (
                <span key={f.id} className="flex min-w-0 items-center gap-1">
                  <span aria-hidden>›</span>
                  <Link href={folderHref(subject.id, f.id)} className="hover:text-foreground truncate">
                    {f.name}
                  </Link>
                </span>
              ))}
            </>
          ) : (
            <Link href="/notes" className="hover:text-foreground">
              Notes
            </Link>
          )}
        </nav>
        <SaveIndicator state={autosave.state} offline={loaded.offline} retry={autosave.retry} />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={note.is_favorite ? "Remove from favourites" : "Add to favourites"}
          aria-pressed={note.is_favorite}
          disabled={loaded.offline}
          onClick={() => updateMeta.mutate({ id: note.id, patch: { is_favorite: !note.is_favorite } })}
        >
          <Star className={cn(note.is_favorite && "fill-amber-400 text-amber-400")} />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Note options">
              {busy ? <Spinner /> : <EllipsisVertical />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem disabled={loaded.offline} onSelect={() => setHistoryOpen(true)}>
              <History /> Version history
            </DropdownMenuItem>
            <DropdownMenuItem disabled={loaded.offline} onSelect={() => setMoveOpen(true)}>
              <FolderInput /> Move
            </DropdownMenuItem>
            {features.ai && isText && (
              <DropdownMenuItem disabled={loaded.offline} onSelect={() => router.push(`/ai?noteId=${note.id}${note.subject_id ? `&subjectId=${note.subject_id}` : ""}`)}>
                <Sparkles /> Ask AI about this note
              </DropdownMenuItem>
            )}
            {isText && readAloud.supported && (
              <DropdownMenuItem
                onSelect={() =>
                  readAloud.speaking ? readAloud.stop() : readAloud.speak(`${title}. ${editorRef.current?.getText({ blockSeparator: "\n" }) ?? ""}`)
                }
              >
                {readAloud.speaking ? <VolumeX /> : <Volume2 />} {readAloud.speaking ? "Stop reading" : "Read aloud"}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {isText ? (
              <>
                <DropdownMenuItem onSelect={() => void runExport("print")}>
                  <Printer /> Print or save as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void runExport("html")}>
                  <Download /> Download as web page (.html)
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void runExport("text")}>
                  <Download /> Download as plain text (.txt)
                </DropdownMenuItem>
              </>
            ) : (
              <>
                <DropdownMenuItem onSelect={() => void runExport("pdf")}>
                  <Download /> Download as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void runExport("png")}>
                  <Download /> Download current page as image
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={loaded.offline}
              onSelect={async () => {
                await flushAll();
                trash.mutate({ type: "note", id: note.id, name: title }, { onSuccess: () => router.push(backHref) });
              }}
            >
              <Trash2 /> Move to recycle bin
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {remoteChanged && (
        <div className="bg-primary/10 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-sm">
          <span>This note was changed on another device.</span>
          <Button size="sm" variant="outline" onClick={() => void reload()}>
            <RefreshCw /> Show latest
          </Button>
        </div>
      )}
      {loaded.offline && (
        <div className="bg-muted text-muted-foreground border-b px-4 py-2 text-sm">
          You&apos;re offline. Showing the copy saved on this device; your edits are saved to your account when you reconnect.
        </div>
      )}

      <div className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-8">
        <label htmlFor="note-title" className="sr-only">
          Title
        </label>
        <input
          id="note-title"
          value={title}
          onChange={(event) => changeTitle(event.target.value)}
          maxLength={300}
          placeholder="Untitled note"
          className="placeholder:text-muted-foreground/60 w-full bg-transparent text-3xl font-semibold tracking-tight outline-none"
          onKeyDown={(event) => {
            if (event.key === "Enter" && isText) {
              event.preventDefault();
              editorRef.current?.commands.focus("start");
            }
          }}
        />
        <p className="text-muted-foreground mt-1 mb-2 text-xs">
          {isText ? `${words} ${words === 1 ? "word" : "words"}` : "Handwritten notebook"}
        </p>
      </div>

      <div className="flex-1">
        {isText ? (
          <TextNoteEditor
            note={note}
            title={title}
            onChange={(edit) => {
              setWords(edit.wordCount);
              autosave.change(edit);
            }}
            onEditorReady={(editor) => {
              editorRef.current = editor;
            }}
          />
        ) : (
          <NotebookEditor note={note} handleRef={notebookRef} offline={loaded.offline} />
        )}
      </div>

      <VersionHistory note={note} open={historyOpen} onOpenChange={setHistoryOpen} beforeRestore={flushAll} onRestored={() => void reload()} />
      <MoveDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        title="Move note"
        initial={note.subject_id ? { subjectId: note.subject_id, folderId: note.folder_id } : null}
        allowUnfiled
        onMove={async (target) => {
          await updateMeta.mutateAsync({
            id: note.id,
            patch: { subject_id: target?.subjectId ?? null, folder_id: target?.folderId ?? null },
          });
          toast.success("Note moved");
        }}
      />
    </div>
  );
}

export type { Note };
