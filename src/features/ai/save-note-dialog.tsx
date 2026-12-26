"use client";

import { generateJSON, generateText } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { noteExtensions } from "@/features/notes/editor/extensions";
import { useCreateNote } from "@/features/notes/hooks";
import type { ContextSource } from "@/lib/ai/context";

import { Markdown } from "./markdown";

/** Renders Markdown off-screen and converts it into the note editor's document format. */
function markdownToNote(markdown: string, sources: ContextSource[]) {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<Markdown text={markdown} sources={sources} mode="note" />));
  const html = host.firstElementChild?.innerHTML ?? "";
  root.unmount();
  const extensions = noteExtensions({ onMathClick: () => undefined });
  const json = generateJSON(html, extensions);
  const text = generateText(json, extensions, { blockSeparator: "\n" });
  return { json, text };
}

export function SaveNoteDialog({
  open,
  onOpenChange,
  markdown,
  sources,
  defaultTitle,
  defaultDestination,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  markdown: string;
  sources: ContextSource[];
  defaultTitle: string;
  defaultDestination: Destination;
}) {
  const router = useRouter();
  const create = useCreateNote();
  const [title, setTitle] = useState(defaultTitle);
  const [destination, setDestination] = useState<Destination>(defaultDestination);

  async function save() {
    const { json, text } = markdownToNote(markdown, sources);
    const note = await create.mutateAsync({
      title: title.trim() || "AI notes",
      noteType: "text",
      subjectId: destination.subjectId,
      folderId: destination.folderId,
      content: json,
      contentText: text,
    });
    onOpenChange(false);
    toast.success("Saved as a note", { action: { label: "Open", onClick: () => router.push(`/notes/open?id=${note.id}`) } });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Save as a note</DialogTitle>
          <DialogDescription>The answer becomes a typed note you can edit, with headings, tables and formulas kept.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="ai-note-title">Title</Label>
            <Input id="ai-note-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <DestinationSelect value={destination} onChange={setDestination} idPrefix="ai-note" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={create.isPending}>
            {create.isPending && <Spinner />}
            Save note
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
