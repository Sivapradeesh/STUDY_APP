"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FolderOpen, GripVertical, Search, Upload, X } from "lucide-react";
import { useMemo, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { DocumentIcon } from "@/features/documents/document-icon";
import { useDocuments } from "@/features/documents/hooks";
import { useDocumentLocation } from "@/features/documents/documents-page";
import { checkFileType, readHead, type DocumentKind } from "@/lib/files/file-types";
import { localDb } from "@/lib/offline/db";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { formatBytes } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { downloadObject, type DocumentSummary } from "@/services/documents";

export const MAX_TOOL_FILE = 50 * 1024 * 1024;

/** A file a tool works on: picked from the device, or a stored document. */
export type SourceFile = {
  key: string;
  name: string;
  blob: Blob;
  kind: DocumentKind;
  document?: Pick<DocumentSummary, "id" | "subject_id" | "folder_id" | "storage_path">;
};

/** Props every tool screen takes: its definition and any file handed over (from a document's "Open in PDF tools"). */
export type ToolProps = { tool: import("./registry").ToolDef; initial?: SourceFile[] };
export const NO_FILES: SourceFile[] = [];

export async function sourceFromFile(file: File, allowed: DocumentKind[]): Promise<SourceFile> {
  if (file.size > MAX_TOOL_FILE) throw new Error(`“${file.name}” is ${formatBytes(file.size)}. The limit is 50 MB.`);
  const type = checkFileType(file.name, await readHead(file));
  if (!allowed.includes(type.kind)) throw new Error(`“${file.name}” is a ${type.label} file, which this tool can't use.`);
  return { key: crypto.randomUUID(), name: file.name, blob: file.type === type.mime ? file : new Blob([file], { type: type.mime }), kind: type.kind };
}

export async function sourceFromDocument(doc: DocumentSummary): Promise<SourceFile> {
  const local = await localDb.files.get(doc.id).catch(() => undefined);
  const blob = local?.blob ?? (await downloadObject(getSupabase(), doc.storage_path));
  return { key: crypto.randomUUID(), name: doc.name, blob, kind: doc.kind as DocumentKind, document: doc };
}

/** Pick files from the device (or drop them) and from Documents. */
export function FilePicker({
  accept,
  kinds,
  multiple,
  onAdd,
  label,
  hint,
}: {
  accept: string;
  kinds: DocumentKind[];
  multiple: boolean;
  onAdd: (files: SourceFile[]) => void;
  label: string;
  hint: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list).slice(0, multiple ? 100 : 1);
    if (!files.length) return;
    setBusy(true);
    const added: SourceFile[] = [];
    for (const file of files) {
      try {
        added.push(await sourceFromFile(file, kinds));
      } catch (error) {
        toast.error(errorMessage(error));
      }
    }
    setBusy(false);
    if (added.length) onAdd(added);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void addFiles(event.dataTransfer.files);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn("flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors", dragging && "border-primary bg-primary/5")}
    >
      <p className="font-medium">{label}</p>
      <p className="text-muted-foreground -mt-2 text-sm">{hint}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => input.current?.click()} disabled={busy}>
          {busy ? <Spinner /> : <Upload />} From this device
        </Button>
        <Button variant="outline" onClick={() => setPicking(true)} disabled={busy}>
          <FolderOpen /> From Documents
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">Files are processed on your device. Nothing is uploaded unless you save the result.</p>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          if (e.target.files) void addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <DocumentPickerDialog open={picking} onOpenChange={setPicking} kinds={kinds} multiple={multiple} onPick={onAdd} />
    </div>
  );
}

export function DocumentPickerDialog({
  open,
  onOpenChange,
  kinds,
  multiple,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kinds: DocumentKind[];
  multiple: boolean;
  onPick: (files: SourceFile[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{open && <PickerBody kinds={kinds} multiple={multiple} onPick={onPick} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function PickerBody({ kinds, multiple, onPick, onClose }: { kinds: DocumentKind[]; multiple: boolean; onPick: (files: SourceFile[]) => void; onClose: () => void }) {
  const documents = useDocuments();
  const locationOf = useDocumentLocation();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (documents.data?.documents ?? []).filter((d) => kinds.includes(d.kind as DocumentKind) && (!q || d.name.toLowerCase().includes(q)));
  }, [documents.data, kinds, query]);

  function toggle(id: string) {
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : multiple ? [...c, id] : [id]));
  }

  async function confirm() {
    setBusy(true);
    try {
      const all = documents.data?.documents ?? [];
      const files = await Promise.all(chosen.map((id) => sourceFromDocument(all.find((d) => d.id === id)!)));
      onPick(files);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Choose from Documents</DialogTitle>
        <DialogDescription>{multiple ? "Pick one or more files. They are used in the order you pick them." : "Pick a file."}</DialogDescription>
      </DialogHeader>
      <div className="relative mt-2">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" className="pl-9" aria-label="Search documents" autoFocus />
      </div>
      <div className="mt-3 max-h-80 overflow-auto rounded-lg border">
        {documents.isPending ? (
          <div className="grid gap-2 p-3">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : list.length === 0 ? (
          <p className="text-muted-foreground p-6 text-center text-sm">No matching files in your Documents.</p>
        ) : (
          <ul className="divide-y">
            {list.map((doc) => {
              const order = chosen.indexOf(doc.id);
              return (
                <li key={doc.id}>
                  <button type="button" onClick={() => toggle(doc.id)} aria-pressed={order >= 0} className={cn("hover:bg-muted/60 flex w-full items-center gap-3 px-3 py-2 text-left", order >= 0 && "bg-primary/8")}>
                    <DocumentIcon kind={doc.kind} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{doc.name}</span>
                      <span className="text-muted-foreground block truncate text-xs">{[locationOf(doc), formatBytes(doc.size_bytes)].filter(Boolean).join(" · ")}</span>
                    </span>
                    {order >= 0 && <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs font-semibold">{multiple ? order + 1 : "✓"}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <DialogFooter className="mt-4">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void confirm()} disabled={!chosen.length || busy}>
          {busy && <Spinner />} Use {chosen.length > 1 ? `${chosen.length} files` : "file"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** The chosen files, reorderable by drag or keyboard. */
export function SourceList({ files, onChange, reorderable }: { files: SourceFile[]; onChange: (files: SourceFile[]) => void; reorderable: boolean }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = files.findIndex((f) => f.key === active.id);
    const to = files.findIndex((f) => f.key === over.id);
    onChange(arrayMove(files, from, to));
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={files.map((f) => f.key)} strategy={verticalListSortingStrategy}>
        <ul className="divide-y rounded-xl border">
          {files.map((file, index) => (
            <SourceRow key={file.key} file={file} index={index} reorderable={reorderable} onRemove={() => onChange(files.filter((f) => f.key !== file.key))} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SourceRow({ file, index, reorderable, onRemove }: { file: SourceFile; index: number; reorderable: boolean; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: file.key, disabled: !reorderable });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition: transition }}
      className={cn("bg-card flex items-center gap-3 px-3 py-2 first:rounded-t-xl last:rounded-b-xl", isDragging && "relative z-10 shadow-lg")}
    >
      {reorderable && (
        <button type="button" className="text-muted-foreground cursor-grab touch-none" aria-label={`Move ${file.name}`} {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
      )}
      {reorderable && <span className="tabular text-muted-foreground w-5 text-xs">{index + 1}</span>}
      <DocumentIcon kind={file.kind} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{file.name}</span>
        <span className="text-muted-foreground text-xs">{formatBytes(file.blob.size)}</span>
      </span>
      <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`Remove ${file.name}`}>
        <X />
      </Button>
    </li>
  );
}
