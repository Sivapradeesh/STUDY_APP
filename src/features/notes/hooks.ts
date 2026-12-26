"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { localDb } from "@/lib/offline/db";
import { cacheNote, flushAll, getLocalNote, isNetworkError } from "@/lib/offline/note-sync";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import {
  createNote,
  getNote,
  listNotes,
  listVersions,
  restoreVersion,
  snapshotNote,
  updateNoteMeta,
  type Note,
  type NoteScope,
  type NoteSummary,
  type NoteType,
} from "@/services/notes";

/** Notes saved on this device, for when the server can't be reached. */
async function localSummaries(userId: string, scope?: NoteScope): Promise<NoteSummary[]> {
  try {
    const rows = await localDb.notes.where("userId").equals(userId).toArray();
    return rows
      .filter((n) => !scope || ((!scope.subjectId || n.subjectId === scope.subjectId) && (n.folderId ?? null) === (scope.folderId ?? null)))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((n) => ({
        id: n.id,
        user_id: n.userId,
        title: n.title,
        note_type: n.noteType,
        subject_id: n.subjectId,
        folder_id: n.folderId,
        is_favorite: false,
        word_count: n.wordCount,
        page_count: 0,
        version: n.baseVersion,
        last_edited_at: new Date(n.updatedAt).toISOString(),
        created_at: new Date(n.updatedAt).toISOString(),
      }));
  } catch {
    return [];
  }
}

export type NotesResult = { notes: NoteSummary[]; offline: boolean };

export function useNotes(scope?: NoteScope) {
  const userId = useUserId();
  return useQuery({
    queryKey: scope ? qk.notesIn(scope) : [...qk.notes, "all"],
    queryFn: async (): Promise<NotesResult> => {
      try {
        return { notes: await listNotes(getSupabase(), userId, scope), offline: false };
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        return { notes: await localSummaries(userId, scope), offline: true };
      }
    },
  });
}

export type LoadedNote = { note: Note; offline: boolean };

/**
 * One note with its full content. Falls back to the copy on this device when
 * offline. Unsaved edits on this device are applied over the server copy.
 */
export function useNote(id: string | null) {
  return useQuery({
    queryKey: qk.note(id ?? "none"),
    enabled: !!id,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<LoadedNote | null> => {
      const local = await getLocalNote(id!);
      try {
        const note = await getNote(getSupabase(), id!);
        if (!note) return null;
        await cacheNote(note);
        if (local?.dirty) {
          return {
            note: { ...note, title: local.title, content: local.content, content_text: local.contentText, word_count: local.wordCount },
            offline: false,
          };
        }
        return { note, offline: false };
      } catch (error) {
        if (!isNetworkError(error) || !local) throw error;
        const now = new Date(local.updatedAt).toISOString();
        return {
          offline: true,
          note: {
            id: local.id,
            user_id: local.userId,
            title: local.title,
            content: local.content,
            content_text: local.contentText,
            word_count: local.wordCount,
            note_type: local.noteType,
            subject_id: local.subjectId,
            folder_id: local.folderId,
            version: local.baseVersion,
            is_favorite: false,
            page_count: 0,
            last_edited_at: now,
            created_at: now,
            updated_at: now,
            deleted_at: null,
            trash_batch_id: null,
            search_vector: null,
          },
        };
      }
    },
  });
}

function useInvalidateNotes() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: qk.notes });
    void queryClient.invalidateQueries({ queryKey: [...qk.subjects, "summaries"] });
  };
}

export function useCreateNote() {
  const invalidate = useInvalidateNotes();
  return useMutation({
    mutationFn: (input: { title?: string; noteType: NoteType; subjectId: string | null; folderId: string | null; template?: string; content?: Note["content"]; contentText?: string }) =>
      createNote(getSupabase(), input),
    onSuccess: (note) => {
      void cacheNote(note);
      invalidate();
    },
    onError: (error) => toast.error(isNetworkError(error) ? "You're offline. New notes can be created once you're back online." : errorMessage(error)),
  });
}

export function useUpdateNoteMeta() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateNotes();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateNoteMeta>[2] }) => updateNoteMeta(getSupabase(), id, patch),
    onSuccess: (summary) => {
      queryClient.setQueryData<LoadedNote | null>(qk.note(summary.id), (old) =>
        old ? { ...old, note: { ...old.note, ...summary } } : old,
      );
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useNoteVersions(noteId: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.noteVersions(noteId),
    enabled,
    queryFn: () => listVersions(getSupabase(), noteId),
  });
}

export function useSnapshotNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) => snapshotNote(getSupabase(), noteId),
    onSuccess: (_id, noteId) => {
      void queryClient.invalidateQueries({ queryKey: qk.noteVersions(noteId) });
      toast.success("Version saved");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useRestoreVersion() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateNotes();
  return useMutation({
    mutationFn: ({ versionId }: { versionId: string; noteId: string }) => restoreVersion(getSupabase(), versionId),
    onSuccess: async (note, { noteId }) => {
      try {
        await localDb.notes.delete(noteId);
        await localDb.pages.where("noteId").equals(noteId).delete();
      } catch {
        // ignore
      }
      await cacheNote(note);
      queryClient.setQueryData<LoadedNote | null>(qk.note(noteId), { note, offline: false });
      void queryClient.invalidateQueries({ queryKey: qk.notePages(noteId) });
      void queryClient.invalidateQueries({ queryKey: qk.noteVersions(noteId) });
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/**
 * Saves edits made offline as soon as the app starts or the connection returns.
 * Offline edits live in IndexedDB, so closing the page doesn't lose them.
 */
export function NoteSyncAgent() {
  const userId = useUserId();

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const { saved, remaining } = await flushAll(userId);
      if (!cancelled && saved > 0) {
        toast.success(remaining === 0 ? "Your offline note changes are saved" : `Saved ${saved} offline change${saved === 1 ? "" : "s"}`);
      }
    }
    void run();
    window.addEventListener("online", run);
    return () => {
      cancelled = true;
      window.removeEventListener("online", run);
    };
  }, [userId]);

  return null;
}
