import { connection, type NextRequest } from "next/server";
import { z } from "zod";

import { ConvertError, configuredProvider, convertFile, type ConvertTarget } from "@/lib/convert/providers";
import { authenticateRequest } from "@/lib/supabase/server";

/** Office conversions can take a while on large files. */
export const maxDuration = 120;

const OFFICE = ["doc", "docx", "ppt", "pptx", "xls", "xlsx"];
const MAX_BYTES = 50 * 1024 * 1024;
const MIME: Record<ConvertTarget, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const KIND: Record<ConvertTarget, string> = { pdf: "pdf", docx: "word", pptx: "presentation" };

const Body = z
  .object({
    documentId: z.uuid().optional(),
    tmpPath: z.string().max(200).nullish(),
    name: z.string().max(255).optional(),
    target: z.enum(["pdf", "docx", "pptx"]),
    subjectId: z.uuid().nullish(),
    folderId: z.uuid().nullish(),
  })
  .refine((b) => !!b.documentId !== !!b.tmpPath, { message: "Choose one file." });

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function cleanName(name: string) {
  const base = name
    .replace(/\.[a-z0-9]{1,6}$/i, "")
    .replace(/[\\/\u0000-\u001f\u007f]/g, "")
    .trim();
  return (base || "Document").slice(0, 240);
}

/** Which conversions this server can do. Says nothing about any user. */
export async function GET() {
  await connection();
  const { provider, targets } = configuredProvider();
  return json({ configured: !!provider, provider, targets });
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth) return json({ error: "Please sign in again." }, 401);
  const { supabase, userId } = auth;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "That request wasn't valid." }, 400);
  const body = parsed.data;
  const target = body.target;

  if (!configuredProvider().provider) return json({ error: "Document conversion isn't set up on this server yet." }, 503);

  const { data: limit, error: limitError } = await supabase.rpc("consume_rate_limit", { p_bucket: "convert" });
  if (limitError) return json({ error: "Couldn't start the conversion. Try again." }, 500);
  const limitResult = limit as { allowed: boolean; retry_after_seconds: number };
  if (!limitResult.allowed) {
    const minutes = Math.max(1, Math.ceil(limitResult.retry_after_seconds / 60));
    return json({ error: `You've converted a lot of files recently. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.` }, 429);
  }

  // Where the input is. Row-level security means only the caller's own document or temporary file can be read.
  let source: { path: string; name: string; ext: string; subjectId: string | null; folderId: string | null; documentId: string | null };
  if (body.documentId) {
    const { data: doc } = await supabase
      .from("documents")
      .select("id, name, storage_path, file_extension, subject_id, folder_id")
      .eq("id", body.documentId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!doc) return json({ error: "That document wasn't found." }, 404);
    source = { path: doc.storage_path, name: doc.name, ext: doc.file_extension, subjectId: doc.subject_id, folderId: doc.folder_id, documentId: doc.id };
  } else {
    const path = body.tmpPath!;
    const match = path.match(/^([0-9a-f-]{36})\/tmp\/[0-9a-f-]{36}\.([a-z0-9]{1,5})$/);
    if (!match || match[1] !== userId) return json({ error: "That file wasn't found." }, 404);
    source = { path, name: body.name ?? `Document.${match[2]}`, ext: match[2], subjectId: null, folderId: null, documentId: null };
  }

  const ext = source.ext.toLowerCase();
  const inputOk = target === "pdf" ? OFFICE.includes(ext) : ext === "pdf";
  const started = Date.now();
  const removeTmp = async () => {
    if (!source.documentId) await supabase.storage.from("documents").remove([source.path]);
  };
  const logFailure = async (message: string) => {
    await supabase.from("document_conversion_history").insert({
      operation: target === "pdf" ? "office_to_pdf" : `pdf_to_${target}`,
      status: "failed",
      input_names: [source.name.slice(0, 255)],
      input_document_ids: source.documentId ? [source.documentId] : [],
      provider: "server",
      error_message: message.slice(0, 2000),
      duration_ms: Date.now() - started,
    });
  };

  if (!inputOk) {
    await removeTmp();
    return json({ error: target === "pdf" ? "Choose a Word, PowerPoint or Excel file." : "Choose a PDF." }, 400);
  }

  try {
    const { data: file, error: downloadError } = await supabase.storage.from("documents").download(source.path);
    if (downloadError || !file) throw new ConvertError("The file couldn't be read.", 404);
    if (file.size > MAX_BYTES) throw new ConvertError("This file is over the 50 MB limit.", 413);

    const { bytes, provider } = await convertFile(file, ext, target);
    if (bytes.byteLength > MAX_BYTES) throw new ConvertError("The converted file is over the 50 MB limit.", 413);

    const { data: check } = await supabase.rpc("check_upload", { p_size: bytes.byteLength });
    const verdict = check as { allowed: boolean; reason: string } | null;
    if (!verdict?.allowed) throw new ConvertError(verdict?.reason === "quota_exceeded" ? "Your storage is full. Delete files to make room." : "The converted file is too large to save.", 413);

    const outPath = `${userId}/documents/${crypto.randomUUID()}.${target}`;
    const { error: uploadError } = await supabase.storage.from("documents").upload(outPath, bytes, { contentType: MIME[target], upsert: false });
    if (uploadError) throw new ConvertError("The converted file couldn't be saved.", 500);

    const subjectId = body.subjectId !== undefined ? (body.subjectId ?? null) : source.subjectId;
    const folderId = subjectId ? (body.folderId !== undefined ? (body.folderId ?? null) : source.folderId) : null;
    const name = `${cleanName(source.name)}.${target}`;
    const { data: doc, error: insertError } = await supabase
      .from("documents")
      .insert({
        name,
        storage_path: outPath,
        mime_type: MIME[target],
        file_extension: target,
        kind: KIND[target],
        size_bytes: bytes.byteLength,
        source: "conversion",
        subject_id: subjectId,
        folder_id: folderId,
      })
      .select("id, name")
      .single();
    if (insertError || !doc) {
      await supabase.storage.from("documents").remove([outPath]);
      throw new ConvertError("The converted file couldn't be saved.", 500);
    }

    await supabase.from("document_conversion_history").insert({
      operation: target === "pdf" ? "office_to_pdf" : `pdf_to_${target}`,
      status: "completed",
      input_names: [source.name.slice(0, 255)],
      input_document_ids: source.documentId ? [source.documentId] : [],
      output_document_id: doc.id,
      output_name: name,
      output_size_bytes: bytes.byteLength,
      options: { provider },
      provider: "server",
      duration_ms: Date.now() - started,
    });
    await removeTmp();
    return json({ document: doc });
  } catch (error) {
    const message = error instanceof ConvertError ? error.message : "The conversion failed. Try again later.";
    const status = error instanceof ConvertError ? error.status : 500;
    await logFailure(message).catch(() => undefined);
    await removeTmp().catch(() => undefined);
    return json({ error: message }, status);
  }
}
