import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Tables } from "@/types/database";

export type Conversation = Tables<"ai_conversations">;
export type AiMessage = Tables<"ai_messages">;

export async function listConversations(supabase: PulseraClient, userId: string, limit = 200): Promise<Conversation[]> {
  return unwrap(
    await supabase
      .from("ai_conversations")
      .select("*")
      .eq("user_id", userId)
      .order("last_message_at", { ascending: false })
      .limit(limit),
  );
}

export async function getConversation(supabase: PulseraClient, id: string): Promise<Conversation | null> {
  return unwrapMaybe(await supabase.from("ai_conversations").select("*").eq("id", id).maybeSingle());
}

export async function listMessages(supabase: PulseraClient, conversationId: string): Promise<AiMessage[]> {
  return unwrap(
    await supabase.from("ai_messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(500),
  );
}

export async function renameConversation(supabase: PulseraClient, id: string, title: string) {
  return unwrap(await supabase.from("ai_conversations").update({ title: title.trim().slice(0, 200) }).eq("id", id).select("*").single());
}

/** Deleting a conversation deletes its messages too (foreign key cascade). */
export async function deleteConversation(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("ai_conversations").delete().eq("id", id).select("id"));
}

export async function deleteAllConversations(supabase: PulseraClient, userId: string) {
  unwrap(await supabase.from("ai_conversations").delete().eq("user_id", userId).select("id"));
}
