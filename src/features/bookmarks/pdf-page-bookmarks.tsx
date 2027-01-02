"use client";

import { Bookmark as BookmarkIcon, BookmarkCheck, BookmarkPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { BOOKMARK_LIMITS, type Bookmark } from "@/services/bookmarks";
import { useDeleteBookmark, useDocumentBookmarks, useSaveBookmark } from "./hooks";

type DocInfo = { id: string; name: string; subject_id: string | null };

/** Bookmark controls for the PDF viewer toolbar: this page, and a list of the document's bookmarks. */
export function PdfBookmarkControls({ doc, page, numPages, onJump }: { doc: DocInfo; page: number; numPages: number; onJump: (page: number) => void }) {
  const bookmarks = useDocumentBookmarks(doc.id);
  const [dialog, setDialog] = useState<{ page: number; bookmark?: Bookmark } | null>(null);
  const list = bookmarks.data ?? [];
  const current = list.find((b) => b.page_number === page);

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => setDialog({ page, bookmark: current })}
        aria-label={current ? `Edit the bookmark on page ${page}` : `Bookmark page ${page}`}
        title={current ? "Edit this page's bookmark" : "Bookmark this page"}
        aria-pressed={!!current}
      >
        {current ? <BookmarkCheck className="text-primary" /> : <BookmarkPlus />}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="gap-1.5 px-2" aria-label={`Bookmarks in this document (${list.length})`}>
            <BookmarkIcon /> {list.length}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
          <DropdownMenuLabel>Bookmarks in this PDF</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {list.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">No bookmarks yet. Use the bookmark button to save the page you&apos;re on.</p>
          ) : (
            list.map((b) => (
              <DropdownMenuItem key={b.id} onSelect={() => b.page_number && onJump(b.page_number)} className="items-start">
                <span className="tabular w-10 shrink-0 text-xs text-muted-foreground">p. {b.page_number}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{b.title}</span>
                  {b.note && <span className="block truncate text-xs text-muted-foreground">{b.note}</span>}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={!!dialog} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {dialog && <PageBookmarkForm doc={doc} numPages={numPages} initialPage={dialog.page} bookmark={dialog.bookmark} existing={list} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function PageBookmarkForm({
  doc,
  numPages,
  initialPage,
  bookmark,
  existing,
  onDone,
}: {
  doc: DocInfo;
  numPages: number;
  initialPage: number;
  bookmark?: Bookmark;
  existing: Bookmark[];
  onDone: () => void;
}) {
  const save = useSaveBookmark();
  const remove = useDeleteBookmark();
  const [page, setPage] = useState(String(bookmark?.page_number ?? initialPage));
  const [title, setTitle] = useState(bookmark?.title ?? "");
  const [note, setNote] = useState(bookmark?.note ?? "");
  const pageNumber = Number(page);
  const validPage = Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= numPages;
  const duplicate = !bookmark && validPage ? existing.find((b) => b.page_number === pageNumber) : undefined;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validPage) return toast.error(`Choose a page from 1 to ${numPages}`);
    if (duplicate) return toast.error(`Page ${pageNumber} is already bookmarked`);
    const values = {
      title: (title.trim() || `Page ${pageNumber}`).slice(0, BOOKMARK_LIMITS.title),
      note: note.trim() ? note.trim().slice(0, BOOKMARK_LIMITS.note) : null,
      page_number: pageNumber,
    };
    try {
      if (bookmark) await save.mutateAsync({ id: bookmark.id, values });
      else await save.mutateAsync({ values: { ...values, kind: "pdf_page", document_id: doc.id, subject_id: doc.subject_id } });
      toast.success(bookmark ? "Bookmark saved" : `Page ${pageNumber} bookmarked`);
      onDone();
    } catch {
      // Shown by the mutation.
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{bookmark ? "Edit page bookmark" : "Bookmark a page"}</DialogTitle>
        <DialogDescription className="truncate">{doc.name}</DialogDescription>
      </DialogHeader>
      <div className="my-6 grid gap-4">
        <Field>
          <FieldLabel htmlFor="page-bookmark-page">Page</FieldLabel>
          <Input id="page-bookmark-page" type="number" inputMode="numeric" min={1} max={numPages} value={page} onChange={(e) => setPage(e.target.value)} className="w-28" />
          {duplicate && <p className="text-xs text-amber-600 dark:text-amber-400">This page already has a bookmark.</p>}
        </Field>
        <Field>
          <FieldLabel htmlFor="page-bookmark-title">Title</FieldLabel>
          <Input id="page-bookmark-title" autoFocus value={title} maxLength={BOOKMARK_LIMITS.title} onChange={(e) => setTitle(e.target.value)} placeholder={validPage ? `Page ${pageNumber}` : "Title"} />
        </Field>
        <Field>
          <FieldLabel htmlFor="page-bookmark-note">Note</FieldLabel>
          <Textarea id="page-bookmark-note" rows={3} maxLength={BOOKMARK_LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's on this page (optional)" />
        </Field>
      </div>
      <DialogFooter className="gap-2 sm:justify-between">
        {bookmark ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(bookmark.id, {
                onSuccess: () => {
                  toast.success("Bookmark removed");
                  onDone();
                },
              })
            }
          >
            <Trash2 /> Remove
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending || !!duplicate}>
            {save.isPending && <Spinner />} Save
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
