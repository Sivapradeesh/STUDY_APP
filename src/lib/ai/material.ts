import "server-only";

import type { PulseraClient } from "@/lib/supabase/client";

import { assembleContext, expandFolders, type BuiltContext, type MaterialItem, type Selection } from "./context";

const ROW_LIMIT = 60;

type DocRow = { id: string; name: string; extracted_text: string | null; folder_id: string | null; updated_at: string };
type NoteRow = { id: string; title: string; content_text: string; folder_id: string | null; updated_at: string };

const docItem = (d: DocRow, explicit: boolean): MaterialItem => ({
  type: "document",
  id: d.id,
  title: d.name,
  text: d.extracted_text ?? "",
  explicit,
  updatedAt: d.updated_at,
});
const noteItem = (n: NoteRow, explicit: boolean): MaterialItem => ({
  type: "note",
  id: n.id,
  title: n.title,
  text: n.content_text ?? "",
  explicit,
  updatedAt: n.updated_at,
});

/**
 * Loads the picked material with the caller's own permissions (row-level
 * security), so nobody can pull another person's files into a prompt.
 * Content inside private folders is only included when picked directly.
 */
export async function loadMaterial(supabase: PulseraClient, selection: Selection): Promise<BuiltContext & { privateSkipped: number }> {
  const items: MaterialItem[] = [];
  let privateSkipped = 0;

  if (selection.documentIds.length) {
    const { data } = await supabase
      .from("documents")
      .select("id, name, extracted_text, folder_id, updated_at")
      .in("id", selection.documentIds)
      .is("deleted_at", null);
    for (const d of data ?? []) items.push(docItem(d, true));
  }
  if (selection.noteIds.length) {
    const { data } = await supabase
      .from("notes")
      .select("id, title, content_text, folder_id, updated_at")
      .in("id", selection.noteIds)
      .is("deleted_at", null);
    for (const n of data ?? []) items.push(noteItem(n, true));
  }

  const wide = selection.folderIds.length > 0 || (!!selection.subjectId && !selection.documentIds.length && !selection.noteIds.length);
  if (wide && selection.subjectId) {
    const { data: folders } = await supabase
      .from("folders")
      .select("id, parent_id, is_private")
      .eq("subject_id", selection.subjectId)
      .is("deleted_at", null);
    const all = folders ?? [];

    let docQuery = supabase
      .from("documents")
      .select("id, name, extracted_text, folder_id, updated_at")
      .eq("subject_id", selection.subjectId)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(ROW_LIMIT);
    let noteQuery = supabase
      .from("notes")
      .select("id, title, content_text, folder_id, updated_at")
      .eq("subject_id", selection.subjectId)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(ROW_LIMIT);

    let allowed: ((folderId: string | null) => boolean) | null = null;
    if (selection.folderIds.length) {
      const picked = selection.folderIds.filter((id) => all.some((f) => f.id === id));
      const expanded = expandFolders(all, picked);
      privateSkipped = expanded.privateSkipped;
      const ids = [...expanded.ids];
      if (!ids.length) return { ...assembleContext(items), privateSkipped };
      docQuery = docQuery.in("folder_id", ids);
      noteQuery = noteQuery.in("folder_id", ids);
    } else {
      // Whole subject: leave out private folders and everything inside them.
      const roots = all.filter((f) => !f.parent_id).map((f) => f.id);
      const open = expandFolders(all.filter((f) => !f.is_private), roots.filter((id) => !all.find((f) => f.id === id)?.is_private));
      privateSkipped = all.filter((f) => f.is_private).length;
      allowed = (folderId) => !folderId || open.ids.has(folderId);
    }

    const [{ data: docs }, { data: notes }] = await Promise.all([docQuery, noteQuery]);
    for (const d of docs ?? []) if (!allowed || allowed(d.folder_id)) items.push(docItem(d, false));
    for (const n of notes ?? []) if (!allowed || allowed(n.folder_id)) items.push(noteItem(n, false));
  }

  return { ...assembleContext(items), privateSkipped };
}

/** Subject name only, to give the model a topic. */
export async function subjectName(supabase: PulseraClient, subjectId: string | null | undefined) {
  if (!subjectId) return null;
  const { data } = await supabase.from("subjects").select("name").eq("id", subjectId).maybeSingle();
  return data?.name ?? null;
}
