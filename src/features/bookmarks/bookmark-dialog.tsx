"use client";

import { MonitorPlay } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { SubjectSelect } from "@/features/flashcards/deck-dialog";
import { formatStart, normaliseUrl, parseYouTube, siteName } from "@/lib/bookmarks/links";
import { BOOKMARK_LIMITS, type Bookmark } from "@/services/bookmarks";
import { useSaveBookmark } from "./hooks";

export function BookmarkDialog({ open, onOpenChange, bookmark, defaultSubjectId }: { open: boolean; onOpenChange: (open: boolean) => void; bookmark?: Bookmark | null; defaultSubjectId?: string | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{open && <BookmarkForm bookmark={bookmark} defaultSubjectId={defaultSubjectId} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function BookmarkForm({ bookmark, defaultSubjectId, onDone }: { bookmark?: Bookmark | null; defaultSubjectId?: string | null; onDone: () => void }) {
  const save = useSaveBookmark();
  const isPage = bookmark?.kind === "pdf_page";
  const [link, setLink] = useState(bookmark?.url ?? "");
  const [title, setTitle] = useState(bookmark?.title ?? "");
  const [subjectId, setSubjectId] = useState<string | null>(bookmark?.subject_id ?? defaultSubjectId ?? null);
  const [note, setNote] = useState(bookmark?.note ?? "");

  const youtube = link.trim() ? parseYouTube(link) : null;
  const url = link.trim() ? normaliseUrl(link) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const common = { subject_id: subjectId, note: note.trim() ? note.trim().slice(0, BOOKMARK_LIMITS.note) : null };
    try {
      if (isPage && bookmark) {
        if (!title.trim()) return toast.error("Give the bookmark a title");
        await save.mutateAsync({ id: bookmark.id, values: { ...common, title: title.trim().slice(0, BOOKMARK_LIMITS.title) } });
      } else {
        if (!url) return toast.error("Enter a web address starting with http:// or https://");
        const fallback = youtube ? "YouTube video" : siteName(url);
        const values = {
          ...common,
          title: (title.trim() || fallback).slice(0, BOOKMARK_LIMITS.title),
          url,
          kind: youtube ? "youtube" : "website",
          youtube_video_id: youtube?.id ?? null,
          start_seconds: youtube?.start ?? null,
        };
        await save.mutateAsync({ id: bookmark?.id, values });
      }
      toast.success(bookmark ? "Bookmark saved" : "Bookmark added");
      onDone();
    } catch {
      // Shown by the mutation.
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{bookmark ? "Edit bookmark" : "Add a bookmark"}</DialogTitle>
        <DialogDescription>{isPage ? "A saved page in one of your PDFs." : "Save a website or a YouTube video (with its start time) for later."}</DialogDescription>
      </DialogHeader>
      <div className="my-6 grid gap-4">
        {!isPage && (
          <Field>
            <FieldLabel htmlFor="bookmark-url">Link</FieldLabel>
            <Input id="bookmark-url" inputMode="url" autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" maxLength={2048} />
            <FieldDescription>
              {youtube ? (
                <span className="inline-flex items-center gap-1.5">
                  <MonitorPlay className="size-3.5" aria-hidden /> YouTube video{youtube.start ? ` · starts at ${formatStart(youtube.start)}` : ""}
                </span>
              ) : link.trim() && !url ? (
                "That doesn't look like a web address."
              ) : (
                "Paste a YouTube link with ?t= to keep the start time."
              )}
            </FieldDescription>
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="bookmark-title">Title</FieldLabel>
          <Input
            id="bookmark-title"
            value={title}
            maxLength={BOOKMARK_LIMITS.title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={youtube ? "YouTube video" : url ? siteName(url) : "e.g. Virtualisation explained"}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="bookmark-subject">Subject</FieldLabel>
          <SubjectSelect id="bookmark-subject" value={subjectId} onChange={setSubjectId} />
        </Field>
        <Field>
          <FieldLabel htmlFor="bookmark-note">Note</FieldLabel>
          <Textarea id="bookmark-note" rows={3} maxLength={BOOKMARK_LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it's useful (optional)" />
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner />} {bookmark ? "Save" : "Add bookmark"}
        </Button>
      </DialogFooter>
    </form>
  );
}
