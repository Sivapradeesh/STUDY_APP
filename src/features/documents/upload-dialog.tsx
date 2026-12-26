"use client";

import { FileUp, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUserId } from "@/features/auth/auth-provider";
import { DOCUMENT_ACCEPT, SUPPORTED_LIST } from "@/lib/files/file-types";
import { formatBytes } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { DestinationSelect, type Destination } from "./destination-select";
import { DocumentIcon } from "./document-icon";
import { enqueueUploads } from "./upload-queue";
import { MAX_UPLOAD_BYTES } from "./upload";

function guessKind(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (["doc", "docx"].includes(ext)) return "word";
  if (["ppt", "pptx"].includes(ext)) return "presentation";
  if (["xls", "xlsx"].includes(ext)) return "spreadsheet";
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  if (ext === "txt") return "text";
  return "other";
}

/** Files dropped or picked, plus where to put them. Uploading continues in the background panel. */
export function UploadDialog({
  open,
  onOpenChange,
  destination,
  initialFiles,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  destination?: Destination;
  initialFiles?: File[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && <UploadForm destination={destination ?? { subjectId: null, folderId: null }} initialFiles={initialFiles ?? []} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function UploadForm({ destination: initial, initialFiles, onClose }: { destination: Destination; initialFiles: File[]; onClose: () => void }) {
  const userId = useUserId();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [destination, setDestination] = useState<Destination>(initial);
  const [dragging, setDragging] = useState(false);

  function add(list: FileList | File[] | null) {
    if (!list) return;
    const incoming = Array.from(list);
    const tooBig = incoming.filter((f) => f.size > MAX_UPLOAD_BYTES);
    if (tooBig.length) toast.error(`${tooBig.length === 1 ? `“${tooBig[0].name}” is` : `${tooBig.length} files are`} over the 50 MB limit and won't be uploaded.`);
    setFiles((current) => [...current, ...incoming.filter((f) => f.size <= MAX_UPLOAD_BYTES)]);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    add(event.dataTransfer.files);
  }

  function submit() {
    const count = enqueueUploads(userId, files, destination);
    toast.success(`Uploading ${count} ${count === 1 ? "file" : "files"}`, { description: "You can keep working while they upload." });
    onClose();
  }

  const total = files.reduce((sum, f) => sum + f.size, 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Upload files</DialogTitle>
        <DialogDescription>{SUPPORTED_LIST}. Up to 50 MB each. Files are stored privately.</DialogDescription>
      </DialogHeader>
      <div className="my-4 grid gap-4">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "text-muted-foreground hover:bg-muted/50 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-sm transition-colors",
            dragging && "border-primary bg-primary/5 text-foreground",
          )}
        >
          <FileUp className="text-primary size-8" />
          <span className="text-foreground font-medium">Drop files here or click to choose</span>
          <span className="text-xs">You can pick several at once</span>
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept={DOCUMENT_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
          aria-label="Choose files"
        />
        {files.length > 0 && (
          <ul className="max-h-48 divide-y overflow-auto rounded-lg border">
            {files.map((file, i) => (
              <li key={`${file.name}-${i}`} className="flex items-center gap-3 px-3 py-2">
                <DocumentIcon kind={guessKind(file.name)} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{file.name}</p>
                  <p className="text-muted-foreground text-xs">{formatBytes(file.size)}</p>
                </div>
                <Button variant="ghost" size="icon-sm" onClick={() => setFiles((list) => list.filter((_, j) => j !== i))} aria-label={`Remove ${file.name}`}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <DestinationSelect value={destination} onChange={setDestination} idPrefix="upload" />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={files.length === 0}>
          <FileUp /> Upload {files.length > 0 && `${files.length} (${formatBytes(total)})`}
        </Button>
      </DialogFooter>
    </>
  );
}
