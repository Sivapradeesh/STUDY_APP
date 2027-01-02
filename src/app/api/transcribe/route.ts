import { transcribe } from "ai";
import { connection, type NextRequest } from "next/server";

import { aiTranscriptionModel, configuredAiProvider } from "@/lib/ai/provider";
import { guardAiRequest, json } from "@/lib/ai/server";

/** Long lectures take a while to transcribe. */
export const maxDuration = 300;

/** Speech-to-text APIs take files up to about this size. */
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether recordings can be transcribed on this server. Says nothing about any user. */
export async function GET() {
  await connection();
  const provider = configuredAiProvider();
  return json({ configured: !!provider, provider, maxBytes: MAX_AUDIO_BYTES });
}

/**
 * Transcribes one of the caller's audio documents and stores the words on it
 * (so search and "Ask AI" can use them). The audio is read with the caller's
 * own session, so row-level security keeps it to their files.
 */
export async function POST(request: NextRequest) {
  const auth = await guardAiRequest(request, "ai_heavy");
  if (auth instanceof Response) return auth;
  const { supabase } = auth;

  const body = (await request.json().catch(() => null)) as { documentId?: unknown } | null;
  const documentId = typeof body?.documentId === "string" ? body.documentId : "";
  if (!UUID.test(documentId)) return json({ error: "Choose a recording to transcribe." }, 400);

  const { data: doc } = await supabase
    .from("documents")
    .select("id, storage_path, kind, size_bytes")
    .eq("id", documentId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!doc) return json({ error: "That recording doesn't exist or was moved to the recycle bin." }, 404);
  if (doc.kind !== "audio") return json({ error: "Only audio files can be transcribed." }, 400);
  if (doc.size_bytes > MAX_AUDIO_BYTES) {
    return json({ error: "This recording is over 25 MB, which is more than the speech-to-text service accepts. Record shorter parts to transcribe them." }, 413);
  }

  const { data: file, error: downloadError } = await supabase.storage.from("documents").download(doc.storage_path);
  if (downloadError || !file) return json({ error: "The recording couldn't be read. Try again." }, 502);

  let text: string;
  try {
    const result = await transcribe({
      model: aiTranscriptionModel(),
      audio: new Uint8Array(await file.arrayBuffer()),
      maxRetries: 1,
      abortSignal: request.signal,
    });
    text = result.text.trim();
  } catch (error) {
    if (request.signal.aborted) return json({ error: "Transcription was cancelled." }, 499);
    // Logged without the audio or any transcript.
    console.error("transcription failed", { documentId, reason: (error as Error)?.name ?? "unknown" });
    return json({ error: "The speech-to-text service couldn't transcribe this recording. Try again later." }, 502);
  }
  if (!text) return json({ error: "No speech was found in this recording." }, 422);

  const stored = text.slice(0, 400_000);
  const { error: saveError } = await supabase.from("documents").update({ extracted_text: stored, text_source: "transcript" }).eq("id", doc.id);
  if (saveError) return json({ error: "The transcript couldn't be saved. Try again." }, 500);
  return json({ text: stored });
}
