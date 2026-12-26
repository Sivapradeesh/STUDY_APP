import "server-only";

import type { Json } from "@/types/database";
import type { PulseraClient } from "@/lib/supabase/client";
import { authenticateRequest } from "@/lib/supabase/server";

import type { Selection } from "./context";
import { configuredAiProvider } from "./provider";

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export type AiAuth = { supabase: PulseraClient; userId: string };

/**
 * The checks every AI request passes, in order: signed in, AI configured,
 * the student agreed to send material to the AI provider, and under the
 * rate limit. Returns a Response to send back when a check fails.
 */
export async function guardAiRequest(request: Request, bucket: "ai" | "ai_heavy"): Promise<AiAuth | Response> {
  const auth = await authenticateRequest(request);
  if (!auth) return json({ error: "Please sign in again." }, 401);
  if (!configuredAiProvider()) return json({ error: "AI isn't set up on this server yet.", code: "not_configured" }, 503);

  const { data: prefs } = await auth.supabase
    .from("user_preferences")
    .select("ai_data_consent_at")
    .eq("user_id", auth.userId)
    .maybeSingle();
  if (!prefs?.ai_data_consent_at) {
    return json({ error: "Please agree to how AI uses your material first.", code: "consent_required" }, 403);
  }

  const { data: limit, error } = await auth.supabase.rpc("consume_rate_limit", { p_bucket: bucket });
  if (error) return json({ error: "Couldn't start the request. Try again." }, 500);
  const result = limit as { allowed: boolean; retry_after_seconds: number };
  if (!result.allowed) {
    const minutes = Math.max(1, Math.ceil(result.retry_after_seconds / 60));
    return json(
      { error: `You've used the AI a lot recently. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`, code: "rate_limited" },
      429,
    );
  }
  return auth;
}

type ConversationInput = {
  conversationId?: string | null;
  title: string;
  selection: Selection;
  tool: string;
};

export type ConversationRow = { id: string; context: Json; subject_id: string | null };

/** Opens the caller's conversation (RLS keeps it to their own) or starts a new one. */
export async function openConversation(supabase: PulseraClient, input: ConversationInput): Promise<ConversationRow | null> {
  if (input.conversationId) {
    const { data } = await supabase
      .from("ai_conversations")
      .select("id, context, subject_id")
      .eq("id", input.conversationId)
      .maybeSingle();
    return data ?? null;
  }
  const context = { ...input.selection, tool: input.tool } as unknown as { [key: string]: Json };
  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({ title: input.title, subject_id: input.selection.subjectId ?? null, context })
    .select("id, context, subject_id")
    .single();
  if (error) throw error;
  return data;
}

export async function recentMessages(supabase: PulseraClient, conversationId: string, limit = 20) {
  const { data } = await supabase
    .from("ai_messages")
    .select("role, content, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
}

export async function saveMessage(
  supabase: PulseraClient,
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  metadata: Record<string, unknown> = {},
) {
  const { data, error } = await supabase
    .from("ai_messages")
    .insert({ conversation_id: conversationId, role, content: content.slice(0, 100_000), metadata: metadata as { [key: string]: Json } })
    .select("id")
    .single();
  if (error) throw error;
  await supabase.from("ai_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
  return data.id;
}

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Decodes a small image sent from the browser. The image is used for this answer only and never stored. */
export function decodeImage(dataUrl: string): { data: Uint8Array; mediaType: string } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match || !IMAGE_TYPES.has(match[1])) return null;
  const data = Uint8Array.from(Buffer.from(match[2], "base64"));
  if (!data.length || data.length > MAX_IMAGE_BYTES) return null;
  const jpeg = data[0] === 0xff && data[1] === 0xd8;
  const png = data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47;
  const webp = String.fromCharCode(...data.slice(8, 12)) === "WEBP";
  if (!jpeg && !png && !webp) return null;
  return { data, mediaType: match[1] };
}
