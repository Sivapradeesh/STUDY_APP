"use client";

import { create } from "zustand";

import type { UploadHandle } from "@/lib/storage/resumable-upload";
import { errorMessage } from "@/lib/supabase/errors";
import { getSupabase } from "@/lib/supabase/client";
import { checkUpload, type DocumentSummary } from "@/services/documents";
import { prepareFile, storeDocument, type PreparedFile } from "./upload";

export type UploadStatus = "queued" | "checking" | "duplicate" | "uploading" | "done" | "error" | "cancelled";

export type UploadItem = {
  id: string;
  name: string;
  size: number;
  status: UploadStatus;
  progress: number;
  error?: string;
  duplicateOf?: { id: string; name: string; inTrash: boolean };
  document?: DocumentSummary;
  subjectId: string | null;
  folderId: string | null;
};

type QueueState = {
  items: UploadItem[];
  /** Bumped whenever a file finishes, so lists can refresh. */
  completed: number;
};

export const useUploadQueue = create<QueueState>(() => ({ items: [], completed: 0 }));

const files = new Map<string, File>();
const prepared = new Map<string, PreparedFile>();
const handles = new Map<string, UploadHandle>();
let userIdForQueue = "";
let running = 0;
const CONCURRENCY = 2;

function patch(id: string, change: Partial<UploadItem>) {
  useUploadQueue.setState((state) => ({ items: state.items.map((item) => (item.id === id ? { ...item, ...change } : item)) }));
}

/** Adds files to upload into a subject/folder (or none). Returns how many were queued. */
export function enqueueUploads(userId: string, list: File[], destination: { subjectId: string | null; folderId: string | null }) {
  userIdForQueue = userId;
  const items: UploadItem[] = list.map((file) => {
    const id = crypto.randomUUID();
    files.set(id, file);
    return { id, name: file.name, size: file.size, status: "queued", progress: 0, ...destination };
  });
  useUploadQueue.setState((state) => ({ items: [...state.items, ...items] }));
  pump();
  return items.length;
}

function pump() {
  while (running < CONCURRENCY) {
    const next = useUploadQueue.getState().items.find((item) => item.status === "queued");
    if (!next) return;
    running++;
    patch(next.id, { status: "checking" });
    void process(next.id, false).finally(() => {
      running--;
      pump();
    });
  }
}

async function process(id: string, skipDuplicateCheck: boolean) {
  const item = useUploadQueue.getState().items.find((i) => i.id === id);
  if (!item) return;
  try {
    let ready = prepared.get(id);
    if (!ready) {
      const file = files.get(id);
      if (!file) throw new Error("The file is no longer available. Add it again.");
      ready = await prepareFile(file, file.name);
      prepared.set(id, ready);
    }
    if (!skipDuplicateCheck) {
      const check = await checkUpload(getSupabase(), ready.blob.size, ready.hash);
      const dup = check.duplicates[0];
      if (dup) {
        patch(id, { status: "duplicate", duplicateOf: { id: dup.id, name: dup.name, inTrash: dup.in_trash } });
        return;
      }
    }
    if (isCancelled(id)) return;
    patch(id, { status: "uploading", progress: 0 });
    const document = await storeDocument(ready, {
      userId: userIdForQueue,
      subjectId: item.subjectId,
      folderId: item.folderId,
      source: "upload",
      onProgress: (fraction) => patch(id, { progress: fraction }),
      onHandle: (handle) => handles.set(id, handle),
    });
    patch(id, { status: "done", progress: 1, document });
    useUploadQueue.setState((state) => ({ completed: state.completed + 1 }));
    release(id);
  } catch (error) {
    if (isCancelled(id)) return;
    patch(id, { status: "error", error: errorMessage(error) });
  } finally {
    handles.delete(id);
  }
}

function isCancelled(id: string) {
  return useUploadQueue.getState().items.find((i) => i.id === id)?.status === "cancelled";
}

function release(id: string) {
  files.delete(id);
  prepared.delete(id);
}

/** "Upload anyway" after a duplicate warning. */
export function uploadDuplicateAnyway(id: string) {
  running++;
  patch(id, { status: "checking", duplicateOf: undefined });
  void process(id, true).finally(() => {
    running--;
    pump();
  });
}

export function retryUpload(id: string) {
  patch(id, { status: "queued", error: undefined, progress: 0 });
  pump();
}

export function cancelUpload(id: string) {
  handles.get(id)?.abort();
  patch(id, { status: "cancelled" });
  release(id);
}

export function clearFinishedUploads() {
  useUploadQueue.setState((state) => {
    const keep = state.items.filter((i) => !["done", "cancelled", "error", "duplicate"].includes(i.status));
    for (const item of state.items) if (!keep.includes(item)) release(item.id);
    return { items: keep };
  });
}

export function hasActiveUploads() {
  return useUploadQueue.getState().items.some((i) => ["queued", "checking", "uploading"].includes(i.status));
}
