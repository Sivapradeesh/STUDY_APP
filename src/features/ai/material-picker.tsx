"use client";

import { FileText, Folder, FolderLock, NotebookPen, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buildFolderOptions } from "@/features/documents/folder-options";
import { useDocuments } from "@/features/documents/hooks";
import { useNotes } from "@/features/notes/hooks";
import { useSubjects } from "@/features/subjects/hooks";
import { useAllFolders } from "@/features/subjects/move-dialog";
import type { Selection } from "@/lib/ai/context";
import { pluralize } from "@/lib/utilities/format";

const ANY = "__any__";

export const EMPTY_SELECTION: Selection = { subjectId: null, folderIds: [], documentIds: [], noteIds: [] };

export function selectionCount(s: Selection) {
  return s.folderIds.length + s.documentIds.length + s.noteIds.length;
}

/** A short description of what is picked, for the composer's chip. */
export function useSelectionLabel(selection: Selection) {
  const subjects = useSubjects();
  const folders = useAllFolders();
  const docs = useDocuments();
  const notes = useNotes();
  const subject = subjects.data?.find((s) => s.id === selection.subjectId);
  const count = selectionCount(selection);
  if (count === 1) {
    const doc = docs.data?.documents.find((d) => d.id === selection.documentIds[0]);
    const note = notes.data?.notes.find((n) => n.id === selection.noteIds[0]);
    const folder = folders.data?.find((f) => f.id === selection.folderIds[0]);
    return doc?.name ?? note?.title ?? (folder ? `${subject?.name ?? "Folder"} › ${folder.name}` : "1 item");
  }
  if (count > 1) return `${pluralize(count, "item")}${subject ? ` · ${subject.name}` : ""}`;
  if (subject) return `All of ${subject.name}`;
  return null;
}

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export function MaterialPicker({
  open,
  onOpenChange,
  value,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: Selection;
  onChange: (value: Selection) => void;
}) {
  const [draft, setDraft] = useState<Selection>(value);
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState(open);
  // Start from the current choice each time the dialog opens.
  if (open !== opened) {
    setOpened(open);
    if (open) {
      setDraft(value);
      setQuery("");
    }
  }

  const subjects = useSubjects();
  const folders = useAllFolders();
  const docs = useDocuments();
  const notes = useNotes();

  const subjectId = draft.subjectId ?? null;
  const q = query.trim().toLowerCase();
  const folderOptions = useMemo(
    () => buildFolderOptions((folders.data ?? []).filter((f) => f.subject_id === subjectId)),
    [folders.data, subjectId],
  );
  const docList = useMemo(
    () =>
      (docs.data?.documents ?? [])
        .filter((d) => !subjectId || d.subject_id === subjectId)
        .filter((d) => !q || d.name.toLowerCase().includes(q))
        .slice(0, 200),
    [docs.data, subjectId, q],
  );
  const noteList = useMemo(
    () =>
      (notes.data?.notes ?? [])
        .filter((n) => !subjectId || n.subject_id === subjectId)
        .filter((n) => !q || n.title.toLowerCase().includes(q))
        .slice(0, 200),
    [notes.data, subjectId, q],
  );
  const activeSubjects = (subjects.data ?? []).filter((s) => !s.is_archived || s.id === subjectId);
  const count = selectionCount(draft);

  function apply() {
    onChange(draft);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Study material</DialogTitle>
          <DialogDescription>
            The AI answers from what you pick. Only the text and titles of these items are sent, never your name or email.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="ai-subject">Subject</Label>
          <Select
            value={subjectId ?? ANY}
            onValueChange={(v) => setDraft({ ...EMPTY_SELECTION, subjectId: v === ANY ? null : v })}
          >
            <SelectTrigger id="ai-subject" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any subject</SelectItem>
              {activeSubjects.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {subjectId && count === 0 && (
            <p className="text-xs text-muted-foreground">
              Nothing picked below means the whole subject (except private folders).
            </p>
          )}
        </div>

        <Tabs defaultValue={subjectId ? "folders" : "documents"} className="min-h-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <TabsList>
              {subjectId && <TabsTrigger value="folders">Folders</TabsTrigger>}
              <TabsTrigger value="documents">Documents</TabsTrigger>
              <TabsTrigger value="notes">Notes</TabsTrigger>
            </TabsList>
            <div className="relative min-w-40 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter" className="h-8 pl-8" aria-label="Filter material" />
            </div>
          </div>

          {subjectId && (
            <TabsContent value="folders" className="min-h-0">
              <ScrollArea className="h-64 rounded-lg border">
                <ul className="p-1">
                  {folderOptions.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No folders in this subject.</li>}
                  {folderOptions
                    .filter((f) => !q || f.name.toLowerCase().includes(q))
                    .map((f) => (
                      <li key={f.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent" style={{ paddingLeft: 8 + f.depth * 16 }}>
                          <Checkbox
                            checked={draft.folderIds.includes(f.id)}
                            onCheckedChange={() => setDraft({ ...draft, folderIds: toggle(draft.folderIds, f.id) })}
                          />
                          {f.is_private ? <FolderLock className="size-4 text-muted-foreground" /> : <Folder className="size-4 text-muted-foreground" />}
                          <span className="truncate text-sm">{f.name}</span>
                          {f.is_private && <Badge variant="outline">Private</Badge>}
                        </label>
                      </li>
                    ))}
                </ul>
              </ScrollArea>
              <p className="mt-2 text-xs text-muted-foreground">A folder includes its subfolders, except private ones.</p>
            </TabsContent>
          )}

          <TabsContent value="documents" className="min-h-0">
            <ScrollArea className="h-64 rounded-lg border">
              <ul className="p-1">
                {docList.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No documents here.</li>}
                {docList.map((d) => (
                  <li key={d.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
                      <Checkbox
                        checked={draft.documentIds.includes(d.id)}
                        onCheckedChange={() => setDraft({ ...draft, documentIds: toggle(draft.documentIds, d.id) })}
                      />
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm">{d.name}</span>
                      {!d.text_source && <span className="shrink-0 text-xs text-muted-foreground">No readable text</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="notes" className="min-h-0">
            <ScrollArea className="h-64 rounded-lg border">
              <ul className="p-1">
                {noteList.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No notes here.</li>}
                {noteList.map((n) => (
                  <li key={n.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
                      <Checkbox
                        checked={draft.noteIds.includes(n.id)}
                        onCheckedChange={() => setDraft({ ...draft, noteIds: toggle(draft.noteIds, n.id) })}
                      />
                      <NotebookPen className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm">{n.title}</span>
                      {n.note_type === "handwritten" && <span className="shrink-0 text-xs text-muted-foreground">Handwritten</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </TabsContent>
        </Tabs>

        <DialogFooter className="items-center sm:justify-between">
          <Button variant="ghost" onClick={() => setDraft(EMPTY_SELECTION)} disabled={!count && !subjectId}>
            Clear
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={apply}>{count ? `Use ${pluralize(count, "item")}` : subjectId ? "Use whole subject" : "Use no material"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
