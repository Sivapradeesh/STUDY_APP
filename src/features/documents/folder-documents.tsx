"use client";

import { FileUp } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocumentActions } from "./document-actions";
import { DocumentCard } from "./document-card";
import { useDocuments } from "./hooks";
import { UploadDialog } from "./upload-dialog";

/** Files kept directly in a subject or folder, shown in the subject workspace. */
export function FolderDocuments({ subjectId, folderId }: { subjectId: string; folderId: string | null }) {
  const documents = useDocuments({ subjectId, folderId });
  const { actions, dialogs } = useDocumentActions();
  const [uploading, setUploading] = useState(false);
  const [dropped, setDropped] = useState<File[]>([]);
  const list = documents.data?.documents ?? [];
  const offline = documents.data?.offline ?? false;

  return (
    <section
      aria-labelledby="files-heading"
      onDragOver={(e) => {
        if (!offline && e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (offline || !e.dataTransfer.files.length) return;
        e.preventDefault();
        setDropped(Array.from(e.dataTransfer.files));
        setUploading(true);
      }}
    >
      <div className="mb-3 flex items-center gap-2">
        <h2 id="files-heading" className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
          Files
        </h2>
        <span className="tabular text-muted-foreground text-xs">{list.length}</span>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setUploading(true)} disabled={offline}>
          <FileUp /> Upload
        </Button>
      </div>
      {documents.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
      ) : list.length === 0 ? (
        <button
          type="button"
          onClick={() => setUploading(true)}
          disabled={offline}
          className="text-muted-foreground hover:bg-muted/50 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-6 text-sm transition-colors"
        >
          <FileUp className="size-4" /> Upload or drop files here
        </button>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((doc) => (
            <DocumentCard key={doc.id} doc={doc} actions={actions} offline={offline} />
          ))}
        </div>
      )}
      <UploadDialog
        open={uploading}
        onOpenChange={(open) => {
          setUploading(open);
          if (!open) setDropped([]);
        }}
        destination={{ subjectId, folderId }}
        initialFiles={dropped}
      />
      {dialogs}
    </section>
  );
}
