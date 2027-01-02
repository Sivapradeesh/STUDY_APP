"use client";

import { checkFileType, cleanFileName, readHead, type CheckedType } from "@/lib/files/file-types";
import { sha256Hex } from "@/lib/files/hash";
import { formatBytes } from "@/lib/utilities/format";
import { resumableUpload, type UploadHandle } from "@/lib/storage/resumable-upload";
import { getSupabase } from "@/lib/supabase/client";
import { AppError, toAppError } from "@/lib/supabase/errors";
import {
  DOCUMENTS_BUCKET,
  checkUpload,
  documentPath,
  insertDocument,
  removeObject,
  type DocumentSource,
  type DocumentSummary,
  type UploadCheck,
} from "@/services/documents";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export type PreparedFile = { blob: Blob; name: string; type: CheckedType; hash: string };

/** Validates a file (type by content, size) and hashes it. Throws a readable error. */
export async function prepareFile(blob: Blob, name: string): Promise<PreparedFile> {
  if (blob.size === 0) throw new AppError("This file is empty.");
  if (blob.size > MAX_UPLOAD_BYTES) throw new AppError(`This file is ${formatBytes(blob.size)}. The limit is 50 MB per file.`);
  const type = checkFileType(name, await readHead(blob));
  const hash = await sha256Hex(blob);
  return { blob, name: cleanFileName(name), type, hash };
}

export function describeCheck(check: UploadCheck): string | null {
  if (check.reason === "file_too_large") return `The limit is ${formatBytes(check.max_upload_bytes)} per file.`;
  if (check.reason === "quota_exceeded") {
    return `Your storage is full (${formatBytes(check.used_bytes)} of ${formatBytes(check.quota_bytes)} used). Delete files or empty the recycle bin to make room.`;
  }
  return null;
}

export type ExtractedText = { text: string | null; pageCount: number | null; textSource: "pdf" | "plain" | "ocr" | "transcript" | null };

/**
 * Reads the words inside PDFs and text files so search can find them. Runs on
 * the device; nothing is sent anywhere. Scanned PDFs have no text layer, which
 * is fine (the name is still searchable).
 */
export async function extractForSearch(blob: Blob, type: CheckedType): Promise<ExtractedText> {
  try {
    if (type.kind === "pdf") {
      const { openPdf, extractText, closePdf } = await import("@/lib/pdf/pdfjs");
      const pdf = await openPdf(await blob.arrayBuffer());
      try {
        const { text } = await extractText(pdf, { maxPages: 500 });
        return { text: text.trim() ? text : null, pageCount: pdf.numPages, textSource: text.trim() ? "pdf" : null };
      } finally {
        closePdf(pdf);
      }
    }
    if (type.kind === "text") {
      const text = (await blob.slice(0, 1_600_000).text()).slice(0, 400_000);
      return { text, pageCount: null, textSource: "plain" };
    }
  } catch {
    // A PDF that pdf.js can't read is still stored; it just isn't searchable inside.
  }
  return { text: null, pageCount: null, textSource: null };
}

export type StoreOptions = {
  userId: string;
  subjectId: string | null;
  folderId: string | null;
  source: DocumentSource;
  onProgress?: (fraction: number) => void;
  /** Lets the caller cancel the upload. */
  onHandle?: (handle: UploadHandle) => void;
  /** Words already read from the file (a live transcript, OCR), stored for search instead of extracting again. */
  text?: { text: string; source: "ocr" | "transcript" } | null;
};

/** Uploads a prepared file and records it. Removes the stored file if the record can't be saved. */
export async function storeDocument(file: PreparedFile, options: StoreOptions): Promise<DocumentSummary> {
  const supabase = getSupabase();
  const check = await checkUpload(supabase, file.blob.size);
  const problem = describeCheck(check);
  if (problem) throw new AppError(problem);

  const given = options.text?.text.trim() ? options.text : null;
  const extracted: ExtractedText = given
    ? { text: given.text.slice(0, 400_000), pageCount: file.type.kind === "pdf" ? (await extractForSearch(file.blob, file.type)).pageCount : null, textSource: given.source }
    : await extractForSearch(file.blob, file.type);
  const path = documentPath(options.userId, file.type.ext);
  const handle = resumableUpload(DOCUMENTS_BUCKET, path, file.blob, file.type.mime, options.onProgress);
  options.onHandle?.(handle);
  await handle.promise;

  try {
    return await insertDocument(supabase, {
      name: file.name,
      storage_path: path,
      mime_type: file.type.mime,
      file_extension: file.type.ext,
      kind: file.type.kind,
      size_bytes: file.blob.size,
      content_hash: file.hash,
      page_count: extracted.pageCount,
      extracted_text: extracted.text,
      text_source: extracted.textSource,
      source: options.source,
      subject_id: options.subjectId,
      folder_id: options.subjectId ? options.folderId : null,
    });
  } catch (error) {
    await removeObject(supabase, path).catch(() => undefined);
    throw toAppError(error as Error);
  }
}

/** Saves a file the app made (PDF tools, scanner) into Documents. */
export async function saveGeneratedFile(
  data: Blob | Uint8Array,
  name: string,
  mime: string,
  options: Omit<StoreOptions, "onHandle">,
): Promise<DocumentSummary> {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type: mime });
  const prepared = await prepareFile(blob, name);
  return storeDocument(prepared, options);
}
