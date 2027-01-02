import type { PulseraClient } from "@/lib/supabase/client";
import { toAppError, unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Json, Tables, TablesInsert } from "@/types/database";

export type DocumentRow = Tables<"documents">;
export type ConversionRecord = Tables<"document_conversion_history">;

/** Everything except the (possibly large) extracted text, for lists. */
export const DOCUMENT_LIST_COLUMNS =
  "id, user_id, name, kind, mime_type, file_extension, size_bytes, page_count, subject_id, folder_id, is_favorite, source, storage_path, last_opened_at, created_at, updated_at, text_source" as const;
export type DocumentSummary = Pick<
  DocumentRow,
  | "id"
  | "user_id"
  | "name"
  | "kind"
  | "mime_type"
  | "file_extension"
  | "size_bytes"
  | "page_count"
  | "subject_id"
  | "folder_id"
  | "is_favorite"
  | "source"
  | "storage_path"
  | "last_opened_at"
  | "created_at"
  | "updated_at"
  | "text_source"
>;

export type DocumentScope = { subjectId?: string | null; folderId?: string | null };
export type DocumentSource = "upload" | "scan" | "pdf_tool" | "conversion" | "recording";

export const DOCUMENTS_BUCKET = "documents";

export async function listDocuments(supabase: PulseraClient, userId: string, scope?: DocumentScope, limit = 1000): Promise<DocumentSummary[]> {
  let query = supabase.from("documents").select(DOCUMENT_LIST_COLUMNS).eq("user_id", userId).is("deleted_at", null);
  if (scope) {
    if (scope.subjectId) query = query.eq("subject_id", scope.subjectId);
    query = scope.folderId ? query.eq("folder_id", scope.folderId) : scope.subjectId ? query.is("folder_id", null) : query;
  }
  return unwrap(await query.order("created_at", { ascending: false }).limit(limit));
}

export async function getDocument(supabase: PulseraClient, id: string): Promise<DocumentSummary | null> {
  return unwrapMaybe(await supabase.from("documents").select(DOCUMENT_LIST_COLUMNS).eq("id", id).is("deleted_at", null).maybeSingle());
}

export async function getDocumentText(supabase: PulseraClient, id: string): Promise<string> {
  const row = unwrapMaybe(await supabase.from("documents").select("extracted_text").eq("id", id).maybeSingle());
  return row?.extracted_text ?? "";
}

export type DocumentPatch = Partial<Pick<DocumentRow, "name" | "subject_id" | "folder_id" | "is_favorite" | "last_opened_at">>;

export async function updateDocument(supabase: PulseraClient, id: string, patch: DocumentPatch): Promise<DocumentSummary> {
  return unwrap(await supabase.from("documents").update(patch).eq("id", id).select(DOCUMENT_LIST_COLUMNS).single());
}

export async function insertDocument(supabase: PulseraClient, row: TablesInsert<"documents">): Promise<DocumentSummary> {
  return unwrap(await supabase.from("documents").insert(row).select(DOCUMENT_LIST_COLUMNS).single());
}

/** Where a new file is stored: always under the owner's id (the storage rules require it). */
export function documentPath(userId: string, ext: string): string {
  return `${userId}/documents/${crypto.randomUUID()}.${ext}`;
}

export async function removeObject(supabase: PulseraClient, path: string) {
  await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
}

/** A short-lived private link. `download` makes the browser save it under that name. */
export async function signedUrl(supabase: PulseraClient, path: string, seconds = 3600, download?: string): Promise<string> {
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(path, seconds, download ? { download } : undefined);
  if (error || !data) throw toAppError(error ?? new Error("Couldn't open the file."));
  return data.signedUrl;
}

export async function downloadObject(supabase: PulseraClient, path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).download(path);
  if (error || !data) throw toAppError(error ?? new Error("Couldn't download the file."));
  return data;
}

export type UploadCheck = {
  allowed: boolean;
  reason: "ok" | "file_too_large" | "quota_exceeded";
  used_bytes: number;
  quota_bytes: number;
  max_upload_bytes: number;
  duplicates: { id: string; name: string; subject_id: string | null; folder_id: string | null; in_trash: boolean }[];
};

export async function checkUpload(supabase: PulseraClient, size: number, hash?: string): Promise<UploadCheck> {
  return unwrap(await supabase.rpc("check_upload", { p_size: size, p_hash: hash })) as unknown as UploadCheck;
}

export type StorageUsage = {
  used_bytes: number;
  trashed_bytes: number;
  file_count: number;
  quota_bytes: number | null;
  max_upload_bytes: number | null;
  by_kind: Record<string, number>;
};

export async function getStorageUsage(supabase: PulseraClient): Promise<StorageUsage> {
  return unwrap(await supabase.rpc("get_storage_usage")) as unknown as StorageUsage;
}

// ── Conversion history ────────────────────────────────────────────────────────

export type ConversionLog = {
  operation: string;
  status: "completed" | "failed";
  inputNames: string[];
  inputDocumentIds?: string[];
  outputDocumentId?: string | null;
  outputName?: string | null;
  outputSize?: number | null;
  options?: Record<string, unknown>;
  provider?: "browser" | "server";
  error?: string | null;
  durationMs?: number;
};

export async function logConversion(supabase: PulseraClient, log: ConversionLog): Promise<string> {
  const { data, error } = await supabase.from("document_conversion_history").insert({
    operation: log.operation,
    status: log.status,
    input_names: log.inputNames.map((n) => n.slice(0, 255)),
    input_document_ids: log.inputDocumentIds ?? [],
    output_document_id: log.outputDocumentId ?? null,
    output_name: log.outputName?.slice(0, 255) ?? null,
    output_size_bytes: log.outputSize ?? null,
    options: (log.options ?? {}) as { [key: string]: Json },
    provider: log.provider ?? "browser",
    error_message: log.error?.slice(0, 2000) ?? null,
    duration_ms: log.durationMs != null ? Math.round(log.durationMs) : null,
  }).select("id").single();
  if (error || !data) throw toAppError(error ?? new Error("Couldn't save the history."));
  return data.id;
}

/** Links a history entry to the document its result was saved as. */
export async function linkConversionOutput(supabase: PulseraClient, id: string, documentId: string) {
  unwrap(await supabase.from("document_conversion_history").update({ output_document_id: documentId }).eq("id", id));
}

export async function listConversions(supabase: PulseraClient, userId: string, limit = 30): Promise<ConversionRecord[]> {
  return unwrap(await supabase.from("document_conversion_history").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit));
}

export async function deleteConversion(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("document_conversion_history").delete().eq("id", id));
}

/** The words stored for a file and where they came from (PDF text, OCR, transcript). Loaded only when shown. */
export async function getDocumentTextWithSource(supabase: PulseraClient, id: string): Promise<{ text: string | null; source: string | null }> {
  const row = unwrapMaybe(await supabase.from("documents").select("extracted_text, text_source").eq("id", id).maybeSingle());
  return { text: row?.extracted_text ?? null, source: row?.text_source ?? null };
}

/** Stores corrected or newly read words for a file, so search and AI use them. */
export async function saveDocumentText(supabase: PulseraClient, id: string, text: string, source: "ocr" | "transcript" | "pdf" | "plain"): Promise<DocumentSummary> {
  const value = text.trim().slice(0, 400_000);
  return unwrap(
    await supabase
      .from("documents")
      .update({ extracted_text: value || null, text_source: value ? source : null })
      .eq("id", id)
      .select(DOCUMENT_LIST_COLUMNS)
      .single(),
  );
}

/** The biggest files still in the library (not in the recycle bin), largest first. */
export async function largestDocuments(supabase: PulseraClient, userId: string, limit = 8) {
  return unwrap(
    await supabase
      .from("documents")
      .select("id, name, kind, size_bytes, created_at")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("size_bytes", { ascending: false })
      .limit(limit),
  );
}
