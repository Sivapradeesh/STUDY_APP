import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Json, Tables } from "@/types/database";

export type Note = Tables<"notes">;
export type NotePage = Tables<"note_pages">;
export type NoteVersion = Tables<"note_versions">;
export type NoteType = "text" | "handwritten";

/** Everything except the (possibly large) content, for lists. */
export const NOTE_LIST_COLUMNS =
  "id, user_id, title, note_type, subject_id, folder_id, is_favorite, word_count, page_count, version, last_edited_at, created_at" as const;
export type NoteSummary = Pick<
  Note,
  | "id"
  | "user_id"
  | "title"
  | "note_type"
  | "subject_id"
  | "folder_id"
  | "is_favorite"
  | "word_count"
  | "page_count"
  | "version"
  | "last_edited_at"
  | "created_at"
>;

/** Handwritten pages use a fixed A4-shaped coordinate space. */
export const PAGE_WIDTH = 1240;
export const PAGE_HEIGHT = 1754;

export type NoteScope = { subjectId?: string | null; folderId?: string | null };

export async function listNotes(
  supabase: PulseraClient,
  userId: string,
  scope?: NoteScope,
  limit = 200,
): Promise<NoteSummary[]> {
  let query = supabase.from("notes").select(NOTE_LIST_COLUMNS).eq("user_id", userId).is("deleted_at", null);
  if (scope) {
    if (scope.subjectId) query = query.eq("subject_id", scope.subjectId);
    query = scope.folderId ? query.eq("folder_id", scope.folderId) : scope.subjectId ? query.is("folder_id", null) : query;
  }
  return unwrap(await query.order("last_edited_at", { ascending: false }).limit(limit));
}

export async function getNote(supabase: PulseraClient, id: string): Promise<Note | null> {
  return unwrapMaybe(await supabase.from("notes").select("*").eq("id", id).is("deleted_at", null).maybeSingle());
}

export async function createNote(
  supabase: PulseraClient,
  input: { title?: string; noteType: NoteType; subjectId: string | null; folderId: string | null; template?: string; content?: Json | null; contentText?: string },
): Promise<Note> {
  const note = unwrap(
    await supabase
      .from("notes")
      .insert({
        title: input.title?.trim() || "Untitled note",
        note_type: input.noteType,
        subject_id: input.subjectId,
        folder_id: input.subjectId ? input.folderId : null,
        content: input.content ?? null,
        content_text: input.contentText ?? "",
        word_count: input.contentText ? input.contentText.split(/\s+/).filter(Boolean).length : 0,
      })
      .select("*")
      .single(),
  );
  if (input.noteType === "handwritten") {
    unwrap(
      await supabase
        .from("note_pages")
        .insert({ note_id: note.id, page_number: 1, template: input.template ?? "ruled", width: PAGE_WIDTH, height: PAGE_HEIGHT })
        .select("id")
        .single(),
    );
    note.page_count = 1;
  }
  return note;
}

/** Favourite, move. These columns are never written by the editor's saves. */
export async function updateNoteMeta(
  supabase: PulseraClient,
  id: string,
  patch: { is_favorite?: boolean; subject_id?: string | null; folder_id?: string | null },
) {
  return unwrap(await supabase.from("notes").update(patch).eq("id", id).select(NOTE_LIST_COLUMNS).single());
}

export type SaveNoteResult = { note: Note; conflict: boolean };

export async function saveNote(
  supabase: PulseraClient,
  input: { id: string; baseVersion: number; title: string; content: Json | null; contentText: string; wordCount: number },
): Promise<SaveNoteResult> {
  const result = unwrap(
    await supabase.rpc("save_note", {
      p_id: input.id,
      p_base_version: input.baseVersion,
      p_title: input.title,
      p_content: input.content,
      p_content_text: input.contentText,
      p_word_count: input.wordCount,
    }),
  );
  return result as unknown as SaveNoteResult;
}

export async function listPages(supabase: PulseraClient, noteId: string): Promise<NotePage[]> {
  return unwrap(await supabase.from("note_pages").select("*").eq("note_id", noteId).order("page_number"));
}

export type SavePageResult = { page: NotePage; conflict: boolean };

export async function savePage(
  supabase: PulseraClient,
  input: { id: string; baseVersion: number; strokes: Json; images: Json; template: string },
): Promise<SavePageResult> {
  const result = unwrap(
    await supabase.rpc("save_note_page", {
      p_id: input.id,
      p_base_version: input.baseVersion,
      p_strokes: input.strokes,
      p_images: input.images,
      p_template: input.template,
    }),
  );
  return result as unknown as SavePageResult;
}

export async function addPage(supabase: PulseraClient, noteId: string, pageNumber: number, template: string): Promise<NotePage> {
  return unwrap(
    await supabase
      .from("note_pages")
      .insert({ note_id: noteId, page_number: pageNumber, template, width: PAGE_WIDTH, height: PAGE_HEIGHT })
      .select("*")
      .single(),
  );
}

export async function deletePage(supabase: PulseraClient, noteId: string, pageId: string) {
  unwrap(await supabase.from("note_pages").delete().eq("id", pageId).select("id"));
  unwrap(await supabase.rpc("renumber_note_pages", { p_note_id: noteId }));
}

export async function reorderPages(supabase: PulseraClient, noteId: string, pageIds: string[]) {
  unwrap(await supabase.rpc("reorder_note_pages", { p_note_id: noteId, p_page_ids: pageIds }));
}

export async function listVersions(supabase: PulseraClient, noteId: string) {
  return unwrap(
    await supabase
      .from("note_versions")
      .select("id, note_id, version, title, reason, created_at, content_text")
      .eq("note_id", noteId)
      .order("created_at", { ascending: false })
      .limit(50),
  );
}

export async function getVersion(supabase: PulseraClient, id: string): Promise<NoteVersion | null> {
  return unwrapMaybe(await supabase.from("note_versions").select("*").eq("id", id).maybeSingle());
}

export async function snapshotNote(supabase: PulseraClient, noteId: string) {
  return unwrap(await supabase.rpc("note_snapshot", { p_note_id: noteId, p_reason: "manual" }));
}

export async function restoreVersion(supabase: PulseraClient, versionId: string): Promise<Note> {
  return unwrap(await supabase.rpc("restore_note_version", { p_version_id: versionId }));
}

/** Path for an image inside a note (the storage policy requires the user id first). */
export function noteAssetPath(userId: string, noteId: string, extension: string) {
  return `${userId}/notes/${noteId}/${crypto.randomUUID()}.${extension}`;
}
