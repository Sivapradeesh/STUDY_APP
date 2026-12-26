"use client";

import { useState } from "react";
import { toast } from "sonner";

import { NameDialog } from "@/components/common/name-dialog";
import { useMoveToTrash } from "@/features/subjects/hooks";
import { MoveDialog } from "@/features/subjects/move-dialog";
import { baseName, extensionOf, withExtension } from "@/lib/files/file-types";
import { localDb } from "@/lib/offline/db";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { signedUrl, type DocumentSummary } from "@/services/documents";
import { useOfflineIds, useToggleOffline, useUpdateDocument } from "./hooks";
import { ShareDialog } from "./share-dialog";

export function documentHref(id: string) {
  return `/documents/view?id=${id}`;
}

export function triggerDownload(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  triggerDownload(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Saves the file to the device: from the offline copy if there is one, otherwise through a short-lived private link. */
export async function downloadDocument(doc: DocumentSummary) {
  try {
    const local = await localDb.files.get(doc.id).catch(() => undefined);
    if (local) return downloadBlob(local.blob, doc.name);
    triggerDownload(await signedUrl(getSupabase(), doc.storage_path, 300, doc.name), doc.name);
  } catch (error) {
    toast.error(errorMessage(error));
  }
}

export type DocumentActions = {
  open?: (doc: DocumentSummary) => void;
  download: (doc: DocumentSummary) => void;
  rename: (doc: DocumentSummary) => void;
  move: (doc: DocumentSummary) => void;
  favorite: (doc: DocumentSummary) => void;
  share: (doc: DocumentSummary) => void;
  toggleOffline: (doc: DocumentSummary) => void;
  isOffline: (doc: DocumentSummary) => boolean;
  trash: (doc: DocumentSummary) => void;
};

/** Every action on a document, with the dialogs they need. Render `dialogs` once. */
export function useDocumentActions({ onTrashed }: { onTrashed?: (doc: DocumentSummary) => void } = {}) {
  const update = useUpdateDocument();
  const trash = useMoveToTrash();
  const offline = useOfflineIds();
  const toggleOffline = useToggleOffline();
  const [renaming, setRenaming] = useState<DocumentSummary | null>(null);
  const [moving, setMoving] = useState<DocumentSummary | null>(null);
  const [sharing, setSharing] = useState<DocumentSummary | null>(null);

  const actions: DocumentActions = {
    download: (doc) => void downloadDocument(doc),
    rename: setRenaming,
    move: setMoving,
    favorite: (doc) => update.mutate({ id: doc.id, patch: { is_favorite: !doc.is_favorite } }),
    share: setSharing,
    toggleOffline: (doc) => toggleOffline.mutate({ doc, keep: !offline.data?.has(doc.id) }),
    isOffline: (doc) => !!offline.data?.has(doc.id),
    trash: (doc) =>
      trash.mutate(
        { type: "document", id: doc.id, name: doc.name },
        { onSuccess: () => onTrashed?.(doc) },
      ),
  };

  const dialogs = (
    <>
      <NameDialog
        open={!!renaming}
        onOpenChange={(open) => !open && setRenaming(null)}
        title="Rename file"
        label="Name"
        initialValue={renaming ? baseName(renaming.name) : ""}
        maxLength={240}
        submitLabel="Rename"
        onSubmit={async (name) => {
          if (!renaming) return;
          const ext = renaming.file_extension || extensionOf(renaming.name);
          await update.mutateAsync({ id: renaming.id, patch: { name: ext ? withExtension(name, ext) : name } });
          toast.success("Renamed");
        }}
      />
      <MoveDialog
        open={!!moving}
        onOpenChange={(open) => !open && setMoving(null)}
        title={`Move “${moving?.name ?? ""}”`}
        initial={moving?.subject_id ? { subjectId: moving.subject_id, folderId: moving.folder_id } : null}
        allowUnfiled
        onMove={async (target) => {
          if (!moving) return;
          await update.mutateAsync({ id: moving.id, patch: { subject_id: target?.subjectId ?? null, folder_id: target?.folderId ?? null } });
          toast.success("File moved");
        }}
      />
      <ShareDialog doc={sharing} open={!!sharing} onOpenChange={(open) => !open && setSharing(null)} />
    </>
  );

  return { actions, dialogs };
}
