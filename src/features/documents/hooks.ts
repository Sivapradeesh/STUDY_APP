"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { localDb } from "@/lib/offline/db";
import { isNetworkError } from "@/lib/offline/note-sync";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import {
  deleteConversion,
  downloadObject,
  getDocument,
  getStorageUsage,
  listConversions,
  listDocuments,
  updateDocument,
  type DocumentPatch,
  type DocumentScope,
  type DocumentSummary,
} from "@/services/documents";
import { useUploadQueue } from "./upload-queue";

export type DocumentsResult = { documents: DocumentSummary[]; offline: boolean };

async function offlineSummaries(userId: string, scope?: DocumentScope): Promise<DocumentSummary[]> {
  try {
    const rows = await localDb.files.where("userId").equals(userId).toArray();
    return rows
      .map((r) => r.meta as unknown as DocumentSummary)
      .filter((d) => !scope || ((!scope.subjectId || d.subject_id === scope.subjectId) && (d.folder_id ?? null) === (scope.folderId ?? null)));
  } catch {
    return [];
  }
}

export function useDocuments(scope?: DocumentScope) {
  const userId = useUserId();
  return useQuery({
    queryKey: scope ? qk.documentsIn(scope) : [...qk.documents, "all"],
    queryFn: async (): Promise<DocumentsResult> => {
      try {
        return { documents: await listDocuments(getSupabase(), userId, scope), offline: false };
      } catch (error) {
        if (isNetworkError(error)) return { documents: await offlineSummaries(userId, scope), offline: true };
        throw error;
      }
    },
  });
}

export function useDocument(id: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.document(id ?? "none"),
    enabled: !!id,
    queryFn: async (): Promise<{ document: DocumentSummary | null; offline: boolean }> => {
      try {
        return { document: await getDocument(getSupabase(), id!), offline: false };
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const local = await localDb.files.get(id!).catch(() => undefined);
        return { document: local && local.userId === userId ? (local.meta as unknown as DocumentSummary) : null, offline: true };
      }
    },
  });
}

function useInvalidateDocuments() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: qk.documents });
    void queryClient.invalidateQueries({ queryKey: qk.storageUsage });
    void queryClient.invalidateQueries({ queryKey: qk.subjects });
  };
}

export function useUpdateDocument() {
  const invalidate = useInvalidateDocuments();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: DocumentPatch }) => updateDocument(getSupabase(), id, patch),
    onSuccess: async (doc) => {
      invalidate();
      // Keep an offline copy's details current.
      const local = await localDb.files.get(doc.id).catch(() => undefined);
      if (local) await localDb.files.update(doc.id, { name: doc.name, meta: doc as unknown as Record<string, unknown> });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/** Records that a document was opened (for "Recent"). Quietly ignores failures. */
export function useMarkOpened(doc: DocumentSummary | null | undefined, offline: boolean) {
  const queryClient = useQueryClient();
  const id = doc?.id;
  useEffect(() => {
    if (!id || offline) return;
    void updateDocument(getSupabase(), id, { last_opened_at: new Date().toISOString() })
      .then(() => queryClient.invalidateQueries({ queryKey: [...qk.documents, "all"] }))
      .catch(() => undefined);
  }, [id, offline, queryClient]);
}

export function useStorageUsage() {
  return useQuery({ queryKey: qk.storageUsage, queryFn: () => getStorageUsage(getSupabase()) });
}

/** The file's bytes: the offline copy if there is one, otherwise downloaded (kept in memory only). */
export function useDocumentBlob(doc: DocumentSummary | null | undefined) {
  return useQuery({
    queryKey: ["document-blob", doc?.id, doc?.storage_path],
    enabled: !!doc,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    queryFn: async (): Promise<Blob> => {
      const local = await localDb.files.get(doc!.id).catch(() => undefined);
      if (local) return local.blob;
      return downloadObject(getSupabase(), doc!.storage_path);
    },
  });
}

// ── Offline copies ────────────────────────────────────────────────────────────

const offlineKey = ["offline-files"] as const;

export function useOfflineIds() {
  const userId = useUserId();
  return useQuery({
    queryKey: offlineKey,
    queryFn: async () => new Set((await localDb.files.where("userId").equals(userId).primaryKeys().catch(() => [])) as string[]),
  });
}

export function useToggleOffline() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ doc, keep }: { doc: DocumentSummary; keep: boolean }) => {
      if (!keep) {
        await localDb.files.delete(doc.id);
        return false;
      }
      const blob = await downloadObject(getSupabase(), doc.storage_path);
      await localDb.files.put({
        id: doc.id,
        userId,
        name: doc.name,
        mimeType: doc.mime_type,
        size: blob.size,
        blob,
        savedAt: Date.now(),
        meta: doc as unknown as Record<string, unknown>,
      });
      return true;
    },
    onSuccess: (kept, { doc }) => {
      void queryClient.invalidateQueries({ queryKey: offlineKey });
      toast.success(kept ? "Available offline on this device" : "Removed from this device", { description: doc.name });
    },
    onError: (error) => {
      const quota = error instanceof DOMException && error.name === "QuotaExceededError";
      toast.error(quota ? "This device has no room left for offline files." : errorMessage(error));
    },
  });
}

// ── Conversion history ────────────────────────────────────────────────────────

export function useConversions() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.conversions, queryFn: () => listConversions(getSupabase(), userId) });
}

export function useDeleteConversion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteConversion(getSupabase(), id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.conversions }),
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/** Refreshes document lists whenever a queued upload finishes. Mounted once in the app shell. */
export function useRefreshOnUpload() {
  const queryClient = useQueryClient();
  const completed = useUploadQueue((s) => s.completed);
  useEffect(() => {
    if (completed === 0) return;
    void queryClient.invalidateQueries({ queryKey: qk.documents });
    void queryClient.invalidateQueries({ queryKey: qk.storageUsage });
    void queryClient.invalidateQueries({ queryKey: qk.subjects });
  }, [completed, queryClient]);
}
