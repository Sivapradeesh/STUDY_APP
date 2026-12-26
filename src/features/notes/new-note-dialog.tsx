"use client";

import { FilePenLine, NotebookPen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useAllFolders } from "@/features/subjects/move-dialog";
import { useSubjects } from "@/features/subjects/hooks";
import { pathTo } from "@/features/subjects/folder-utils";
import { cn } from "@/lib/utils";
import type { Json } from "@/types/database";
import type { NoteType } from "@/services/notes";
import { useCreateNote } from "./hooks";
import { PAGE_TEMPLATES, type PageTemplate } from "./notebook/templates";
import { NOTE_TEMPLATES, type NoteTemplateId } from "./templates";

const NONE = "__none__";

export function noteHref(id: string) {
  return `/notes/open?id=${id}`;
}

export function NewNoteDialog({
  open,
  onOpenChange,
  subjectId = null,
  folderId = null,
  initialType = "text",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId?: string | null;
  folderId?: string | null;
  initialType?: NoteType;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {open && <NewNoteForm subjectId={subjectId} folderId={folderId} initialType={initialType} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function NewNoteForm({
  subjectId: initialSubject,
  folderId: initialFolder,
  initialType,
  onClose,
}: {
  subjectId: string | null;
  folderId: string | null;
  initialType: NoteType;
  onClose: () => void;
}) {
  const router = useRouter();
  const create = useCreateNote();
  const subjects = useSubjects();
  const folders = useAllFolders();
  const [type, setType] = useState<NoteType>(initialType);
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState<NoteTemplateId>("blank");
  const [paper, setPaper] = useState<PageTemplate>("ruled");
  const [subjectId, setSubjectId] = useState<string | null>(initialSubject);
  const [folderId, setFolderId] = useState<string | null>(initialFolder);

  const activeSubjects = (subjects.data ?? []).filter((s) => !s.is_archived || s.id === subjectId);
  const subjectFolders = (folders.data ?? []).filter((f) => f.subject_id === subjectId);

  async function submit() {
    const chosen = NOTE_TEMPLATES.find((t) => t.id === template);
    const content = type === "text" ? ((chosen?.content() ?? null) as Json | null) : null;
    const fallbackTitle = type === "text" && chosen && chosen.id !== "blank" ? `${chosen.name} notes` : type === "handwritten" ? "Untitled notebook" : "Untitled note";
    const note = await create.mutateAsync({
      noteType: type,
      title: title.trim() || fallbackTitle,
      subjectId,
      folderId: subjectId ? folderId : null,
      template: paper,
      content,
    });
    onClose();
    router.push(noteHref(note.id));
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit().catch(() => undefined);
      }}
    >
      <DialogHeader>
        <DialogTitle>New note</DialogTitle>
        <DialogDescription>Type it, or write by hand with a pen, stylus, finger or mouse.</DialogDescription>
      </DialogHeader>

      <div className="my-5 grid gap-5">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Note type">
          {(
            [
              { id: "text", label: "Typed note", hint: "Headings, lists, tables, code, formulas", icon: FilePenLine },
              { id: "handwritten", label: "Handwritten", hint: "Pages you write on", icon: NotebookPen },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={type === option.id}
              onClick={() => setType(option.id)}
              className={cn(
                "hover:bg-accent/60 flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors",
                type === option.id && "border-primary bg-primary/5 ring-primary/30 ring-2",
              )}
            >
              <option.icon className="text-primary size-5" />
              <span className="text-sm font-medium">{option.label}</span>
              <span className="text-muted-foreground text-xs">{option.hint}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="note-title">Title</Label>
          <Input
            id="note-title"
            value={title}
            maxLength={300}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={type === "text" ? "For example: Unit 1 – Cloud service models" : "For example: Unit 1 lecture"}
            autoFocus
          />
        </div>

        {type === "text" ? (
          <div className="grid gap-2">
            <Label>Template</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Template">
              {NOTE_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={template === t.id}
                  onClick={() => setTemplate(t.id)}
                  className={cn(
                    "hover:bg-accent/60 rounded-lg border px-3 py-2 text-left transition-colors",
                    template === t.id && "border-primary bg-primary/5",
                  )}
                >
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="text-muted-foreground line-clamp-2 text-xs">{t.description}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-2">
            <Label>Paper</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Paper">
              {PAGE_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={paper === t.id}
                  onClick={() => setPaper(t.id)}
                  className={cn(
                    "hover:bg-accent/60 rounded-lg border px-3 py-1.5 text-sm transition-colors",
                    paper === t.id && "border-primary bg-primary/5 font-medium",
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label>Subject</Label>
            <Select
              value={subjectId ?? NONE}
              onValueChange={(value) => {
                setSubjectId(value === NONE ? null : value);
                setFolderId(null);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>No subject</SelectItem>
                {activeSubjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Folder</Label>
            <Select value={folderId ?? NONE} onValueChange={(value) => setFolderId(value === NONE ? null : value)} disabled={!subjectId}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{subjectId ? "Top of the subject" : "—"}</SelectItem>
                {subjectFolders.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {pathTo(subjectFolders, f.id)
                      .map((x) => x.name)
                      .join(" › ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Spinner />} Create note
        </Button>
      </DialogFooter>
    </form>
  );
}
