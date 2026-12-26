"use client";

import { create } from "zustand";

import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { savePage, saveNote, type Note, type NotePage } from "@/services/notes";
import { localDb, type LocalNote, type LocalPage } from "./db";

/**
 * Offline-first saving for notes and handwritten pages.
 *
 * Every edit is written to IndexedDB first (marked dirty), then saved to the
 * server. Saves for the same item run one at a time, so a device never races
 * itself. If the server copy changed meanwhile, the database keeps the other
 * copy in version history and this device's edit wins: nothing is lost.
 */

export type SyncOutcome = "saved" | "clean" | "offline" | "error";

type SyncState = {
  pending: number;
  lastError: string | null;
  setPending: (pending: number) => void;
  setError: (message: string | null) => void;
};

export const useSyncStatus = create<SyncState>((set) => ({
  pending: 0,
  lastError: null,
  setPending: (pending) => set({ pending }),
  setError: (lastError) => set({ lastError }),
}));

const chains = new Map<string, Promise<unknown>>();
function serial<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = chains.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  chains.set(
    key,
    next.finally(() => {
      if (chains.get(key) === next) chains.delete(key);
    }),
  );
  return next;
}

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = errorMessage(error);
  return /failed to fetch|network|load failed|fetch failed|timeout/i.test(message);
}

async function refreshPending() {
  try {
    const [notes, pages] = await Promise.all([
      localDb.notes.filter((n) => n.dirty).count(),
      localDb.pages.filter((p) => p.dirty).count(),
    ]);
    useSyncStatus.getState().setPending(notes + pages);
  } catch {
    // IndexedDB unavailable (private mode): nothing is queued.
  }
}

// ── Notes ────────────────────────────────────────────────────────────────────
export function localFromNote(note: Note): LocalNote {
  return {
    id: note.id,
    userId: note.user_id,
    title: note.title,
    content: note.content,
    contentText: note.content_text,
    wordCount: note.word_count,
    baseVersion: note.version,
    dirty: false,
    updatedAt: Date.now(),
    subjectId: note.subject_id,
    folderId: note.folder_id,
    noteType: note.note_type as LocalNote["noteType"],
  };
}

export async function getLocalNote(id: string) {
  try {
    return (await localDb.notes.get(id)) ?? null;
  } catch {
    return null;
  }
}

/** Keeps a clean copy of a note on the device (for offline reading). */
export async function cacheNote(note: Note) {
  try {
    const existing = await localDb.notes.get(note.id);
    if (existing?.dirty) return;
    await localDb.notes.put(localFromNote(note));
  } catch {
    // Offline copies are a convenience; ignore storage errors.
  }
}

/** Records an edit on the device. Call flushNote afterwards (debounced). */
export async function writeLocalNote(
  base: LocalNote,
  edit: Pick<LocalNote, "title" | "content" | "contentText" | "wordCount">,
): Promise<LocalNote> {
  const current = (await getLocalNote(base.id)) ?? base;
  const next: LocalNote = { ...current, ...edit, dirty: true, updatedAt: Date.now() };
  try {
    await localDb.notes.put(next);
  } catch {
    // Without IndexedDB the edit still goes straight to the server.
  }
  void refreshPending();
  return next;
}

export type FlushNoteResult = { outcome: SyncOutcome; note?: Note; conflict?: boolean; local?: LocalNote | null };

/** Saves the device copy of a note to the server if it has unsaved edits. */
export function flushNote(id: string, fallback?: LocalNote): Promise<FlushNoteResult> {
  return serial(`note:${id}`, async () => {
    const local = (await getLocalNote(id)) ?? fallback ?? null;
    if (!local?.dirty) return { outcome: "clean" as const, local };
    const startedAt = local.updatedAt;
    try {
      const { note, conflict } = await saveNote(getSupabase(), {
        id,
        baseVersion: local.baseVersion,
        title: local.title,
        content: local.content,
        contentText: local.contentText,
        wordCount: local.wordCount,
      });
      let latest: LocalNote | null = null;
      try {
        await localDb.transaction("rw", localDb.notes, async () => {
          const now = await localDb.notes.get(id);
          const stillSame = !now || now.updatedAt === startedAt;
          latest = { ...(now ?? local), baseVersion: note.version, dirty: !stillSame };
          await localDb.notes.put(latest);
        });
      } catch {
        latest = { ...local, baseVersion: note.version, dirty: false };
      }
      useSyncStatus.getState().setError(null);
      void refreshPending();
      return { outcome: "saved" as const, note, conflict, local: latest };
    } catch (error) {
      const offline = isNetworkError(error);
      if (!offline) useSyncStatus.getState().setError(errorMessage(error));
      return { outcome: offline ? ("offline" as const) : ("error" as const), local };
    }
  });
}

// ── Handwritten pages ────────────────────────────────────────────────────────
export function localFromPage(page: NotePage): LocalPage {
  return {
    id: page.id,
    noteId: page.note_id,
    userId: page.user_id,
    pageNumber: page.page_number,
    template: page.template,
    width: page.width,
    height: page.height,
    strokes: page.strokes,
    images: page.images,
    baseVersion: page.version,
    dirty: false,
    updatedAt: Date.now(),
  };
}

export async function getLocalPages(noteId: string): Promise<LocalPage[]> {
  try {
    return (await localDb.pages.where("noteId").equals(noteId).toArray()).sort((a, b) => a.pageNumber - b.pageNumber);
  } catch {
    return [];
  }
}

/** Merges server pages with device copies: unsaved device edits win. */
export async function mergePages(serverPages: NotePage[]): Promise<LocalPage[]> {
  const result: LocalPage[] = [];
  for (const page of serverPages) {
    let local: LocalPage | undefined;
    try {
      local = await localDb.pages.get(page.id);
    } catch {
      local = undefined;
    }
    const merged = local?.dirty ? { ...local, pageNumber: page.page_number } : localFromPage(page);
    result.push(merged);
    try {
      await localDb.pages.put(merged);
    } catch {
      // ignore
    }
  }
  return result;
}

export async function writeLocalPage(page: LocalPage, edit: Pick<LocalPage, "strokes" | "images" | "template">) {
  const next: LocalPage = { ...page, ...edit, dirty: true, updatedAt: Date.now() };
  try {
    await localDb.pages.put(next);
  } catch {
    // ignore
  }
  void refreshPending();
  return next;
}

export async function forgetPage(pageId: string) {
  try {
    await localDb.pages.delete(pageId);
  } catch {
    // ignore
  }
}

export type FlushPageResult = { outcome: SyncOutcome; page?: NotePage; conflict?: boolean };

export function flushPage(id: string, fallback?: LocalPage): Promise<FlushPageResult> {
  return serial(`page:${id}`, async () => {
    let local: LocalPage | null = null;
    try {
      local = (await localDb.pages.get(id)) ?? fallback ?? null;
    } catch {
      local = fallback ?? null;
    }
    if (!local?.dirty) return { outcome: "clean" as const };
    const startedAt = local.updatedAt;
    try {
      const { page, conflict } = await savePage(getSupabase(), {
        id,
        baseVersion: local.baseVersion,
        strokes: local.strokes,
        images: local.images,
        template: local.template,
      });
      try {
        await localDb.transaction("rw", localDb.pages, async () => {
          const now = await localDb.pages.get(id);
          const stillSame = !now || now.updatedAt === startedAt;
          await localDb.pages.put({ ...(now ?? local!), baseVersion: page.version, dirty: !stillSame });
        });
      } catch {
        // ignore
      }
      useSyncStatus.getState().setError(null);
      void refreshPending();
      return { outcome: "saved" as const, page, conflict };
    } catch (error) {
      const offline = isNetworkError(error);
      if (!offline) {
        // The page was deleted elsewhere: drop the orphaned device copy.
        if ((error as { code?: string }).code === "P0002") await forgetPage(id);
        else useSyncStatus.getState().setError(errorMessage(error));
      }
      return { outcome: offline ? ("offline" as const) : ("error" as const) };
    }
  });
}

// ── Everything ───────────────────────────────────────────────────────────────
/** Saves every unsaved note and page on this device (on start-up and when back online). */
export async function flushAll(userId: string): Promise<{ saved: number; remaining: number }> {
  let saved = 0;
  try {
    const notes = await localDb.notes.filter((n) => n.dirty && n.userId === userId).toArray();
    for (const n of notes) if ((await flushNote(n.id)).outcome === "saved") saved += 1;
    const pages = await localDb.pages.filter((p) => p.dirty && p.userId === userId).toArray();
    for (const p of pages) if ((await flushPage(p.id)).outcome === "saved") saved += 1;
  } catch {
    // IndexedDB unavailable.
  }
  await refreshPending();
  return { saved, remaining: useSyncStatus.getState().pending };
}

export async function pendingCount(): Promise<number> {
  await refreshPending();
  return useSyncStatus.getState().pending;
}
