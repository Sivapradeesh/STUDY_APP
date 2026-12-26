import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Database, Tables, TablesInsert, TablesUpdate } from "@/types/database";

export type Subject = Tables<"subjects">;
export type SubjectGroup = Tables<"subject_groups">;
export type Folder = Tables<"folders">;
export type SubjectSummary = Database["public"]["Functions"]["subject_summaries"]["Returns"][number];

// ── Groups (e.g. "MCA Semester 4") ───────────────────────────────────────────
export async function listSubjectGroups(supabase: PulseraClient, userId: string) {
  return unwrap(await supabase.from("subject_groups").select("*").eq("user_id", userId).order("position").order("created_at"));
}

export async function createSubjectGroup(supabase: PulseraClient, userId: string, name: string, position: number) {
  return unwrap(
    await supabase.from("subject_groups").insert({ user_id: userId, name: name.trim(), position }).select("*").single(),
  );
}

export async function updateSubjectGroup(supabase: PulseraClient, id: string, patch: TablesUpdate<"subject_groups">) {
  return unwrap(await supabase.from("subject_groups").update(patch).eq("id", id).select("*").single());
}

/** Subjects in the group move to "Ungrouped" (the foreign key sets their group to null). */
export async function deleteSubjectGroup(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("subject_groups").delete().eq("id", id).select("id"));
}

export async function reorderSubjectGroups(supabase: PulseraClient, ids: string[]) {
  const { error } = await supabase.rpc("reorder_subject_groups", { p_ids: ids });
  if (error) throw error;
}

// ── Subjects ─────────────────────────────────────────────────────────────────
export async function listSubjects(supabase: PulseraClient, userId: string) {
  return unwrap(
    await supabase
      .from("subjects")
      .select("*")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("position")
      .order("created_at"),
  );
}

export async function getSubject(supabase: PulseraClient, id: string) {
  return unwrapMaybe(await supabase.from("subjects").select("*").eq("id", id).is("deleted_at", null).maybeSingle());
}

export async function createSubject(supabase: PulseraClient, values: TablesInsert<"subjects">) {
  return unwrap(await supabase.from("subjects").insert(values).select("*").single());
}

export async function updateSubject(supabase: PulseraClient, id: string, patch: TablesUpdate<"subjects">) {
  return unwrap(await supabase.from("subjects").update(patch).eq("id", id).select("*").single());
}

export async function reorderSubjects(supabase: PulseraClient, groupId: string | null, ids: string[]) {
  const { error } = await supabase.rpc("reorder_subjects", { p_group_id: groupId, p_ids: ids });
  if (error) throw error;
}

export async function listSubjectSummaries(supabase: PulseraClient, days = 7) {
  return unwrap(await supabase.rpc("subject_summaries", { p_days: days }));
}

// ── Folders ──────────────────────────────────────────────────────────────────
export async function listFolders(supabase: PulseraClient, subjectId: string) {
  return unwrap(
    await supabase
      .from("folders")
      .select("*")
      .eq("subject_id", subjectId)
      .is("deleted_at", null)
      .order("position")
      .order("name"),
  );
}

export async function listAllFolders(supabase: PulseraClient, userId: string) {
  return unwrap(
    await supabase
      .from("folders")
      .select("id, name, subject_id, parent_id, is_private, position, color")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("position")
      .order("name"),
  );
}

export async function createFolder(supabase: PulseraClient, values: TablesInsert<"folders">) {
  return unwrap(await supabase.from("folders").insert(values).select("*").single());
}

export async function updateFolder(supabase: PulseraClient, id: string, patch: TablesUpdate<"folders">) {
  return unwrap(await supabase.from("folders").update(patch).eq("id", id).select("*").single());
}

/**
 * Moves a folder (with everything inside it) under another folder or to the top
 * of a subject. Moving to another subject carries the contents along through
 * the cascading foreign keys; the database rejects moves into its own subtree.
 */
export async function moveFolder(supabase: PulseraClient, id: string, target: { subjectId: string; parentId: string | null }) {
  return updateFolder(supabase, id, { subject_id: target.subjectId, parent_id: target.parentId });
}

export async function reorderFolders(supabase: PulseraClient, ids: string[]) {
  const { error } = await supabase.rpc("reorder_folders", { p_ids: ids });
  if (error) throw error;
}

// ── Recycle bin ──────────────────────────────────────────────────────────────
export type TrashableType = "subject" | "folder" | "note" | "document" | "flashcard_deck";

export async function moveToTrash(supabase: PulseraClient, type: TrashableType, id: string) {
  return unwrap(await supabase.rpc("trash_item", { p_type: type, p_id: id }));
}
