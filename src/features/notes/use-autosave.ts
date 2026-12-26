"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { flushNote, localFromNote, writeLocalNote } from "@/lib/offline/note-sync";
import type { LocalNote } from "@/lib/offline/db";
import { qk } from "@/lib/query-keys";
import type { Note } from "@/services/notes";
import type { LoadedNote } from "./hooks";

export type SaveState = "saved" | "unsaved" | "saving" | "offline" | "error";
export type NoteEdit = Pick<LocalNote, "title" | "content" | "contentText" | "wordCount">;

const SAVE_DELAY = 800;

/**
 * Autosave for a text note: each edit goes to this device first, then to the
 * server after a short pause. Saves also happen when the tab is hidden or the
 * page closes, and again when the connection returns.
 */
export function useNoteAutosave(note: Note, onConflict: () => void) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SaveState>("saved");
  const baseRef = useRef<LocalNote>(localFromNote(note));
  const pendingRef = useRef<NoteEdit | null>(null);
  const timerRef = useRef<number | null>(null);
  const conflictRef = useRef(onConflict);

  useEffect(() => {
    conflictRef.current = onConflict;
  }, [onConflict]);

  const flush = useCallback(async () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const edit = pendingRef.current;
    pendingRef.current = null;
    if (edit) baseRef.current = await writeLocalNote(baseRef.current, edit);
    if (!baseRef.current.dirty && !edit) return;
    setState("saving");
    const result = await flushNote(note.id, baseRef.current);
    if (result.local) baseRef.current = result.local;
    if (result.outcome === "saved" && result.note) {
      const saved = result.note;
      queryClient.setQueryData<LoadedNote | null>(qk.note(note.id), (old) =>
        old ? { ...old, offline: false, note: { ...old.note, version: saved.version, last_edited_at: saved.last_edited_at } } : old,
      );
      void queryClient.invalidateQueries({ queryKey: qk.notes, refetchType: "none" });
      if (result.conflict) conflictRef.current();
      setState(pendingRef.current || baseRef.current.dirty ? "unsaved" : "saved");
    } else if (result.outcome === "clean") {
      setState("saved");
    } else {
      setState(result.outcome === "offline" ? "offline" : "error");
    }
  }, [note.id, queryClient]);

  const change = useCallback(
    (edit: NoteEdit) => {
      pendingRef.current = edit;
      setState("unsaved");
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => void flush(), SAVE_DELAY);
    },
    [flush],
  );

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onOnline = () => void flush();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onHidden);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onHidden);
      window.removeEventListener("online", onOnline);
      void flush();
    };
  }, [flush]);

  // Leaving with edits that couldn't be saved anywhere (no IndexedDB, error): warn.
  useEffect(() => {
    if (state !== "unsaved" && state !== "saving" && state !== "error") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  const retry = useCallback(() => {
    void flush().catch((error) => toast.error(String(error)));
  }, [flush]);

  return { state, change, flush, retry };
}
