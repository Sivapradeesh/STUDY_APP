import { streamText, type ModelMessage } from "ai";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { SelectionSchema, type Selection } from "@/lib/ai/context";
import { loadMaterial, subjectName } from "@/lib/ai/material";
import { conversationTitle, SYSTEM_INSTRUCTIONS, toolPrompt } from "@/lib/ai/prompts";
import { aiModel } from "@/lib/ai/provider";
import { decodeImage, guardAiRequest, json, openConversation, recentMessages, saveMessage } from "@/lib/ai/server";
import { AI_TOOLS } from "@/lib/ai/tools";

export const maxDuration = 300;

const TEXT_TOOLS = ["chat", "explain", "summarize", "short_notes", "detailed_notes", "revision_notes", "important_questions", "explain_image"] as const;

const Body = z.object({
  conversationId: z.uuid().nullish(),
  tool: z.enum(TEXT_TOOLS).default("chat"),
  message: z.string().trim().max(8000).nullish(),
  topic: z.string().trim().max(300).nullish(),
  selection: SelectionSchema.default({ folderIds: [], documentIds: [], noteIds: [] }),
  image: z.string().max(4_500_000).nullish(),
  imageName: z.string().max(200).nullish(),
});

/** One line of newline-delimited JSON per event, so the browser can draw text as it arrives. */
type Event =
  | { type: "meta"; conversationId: string; sources: unknown; skipped: unknown; privateSkipped: number }
  | { type: "delta"; text: string }
  | { type: "done"; messageId: string | null; stopped?: boolean }
  | { type: "error"; message: string };

function storedSelection(context: unknown): Selection | null {
  const parsed = SelectionSchema.safeParse(context);
  return parsed.success ? parsed.data : null;
}

export async function POST(request: NextRequest) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "That request wasn't valid." }, 400);
  const body = parsed.data;
  const def = AI_TOOLS[body.tool];

  const guard = await guardAiRequest(request, body.image ? "ai_heavy" : "ai");
  if (guard instanceof Response) return guard;
  const { supabase } = guard;

  if (body.tool === "chat" && !body.message) return json({ error: "Type a question first." }, 400);
  if (def.needs === "topic" && !body.topic) return json({ error: `Enter a ${def.topicLabel?.toLowerCase() ?? "topic"} first.` }, 400);
  const image = body.image ? decodeImage(body.image) : null;
  if (body.image && !image) return json({ error: "That image couldn't be read. Use a JPG, PNG or WebP under 3 MB." }, 400);
  if (def.needs === "image" && !image) return json({ error: "Choose an image first." }, 400);

  // A conversation keeps the material it started with.
  let conversation = null;
  if (body.conversationId) {
    conversation = await openConversation(supabase, { conversationId: body.conversationId, title: "", selection: body.selection, tool: body.tool });
    if (!conversation) return json({ error: "That conversation wasn't found." }, 404);
  }
  const selection = (conversation && storedSelection(conversation.context)) ?? body.selection;

  const [material, subject] = await Promise.all([loadMaterial(supabase, selection), subjectName(supabase, selection.subjectId)]);
  const hasMaterial = material.sources.length > 0;
  if (def.needs === "material" && !hasMaterial) {
    return json({ error: "The material you picked has no readable text to work from. Pick a PDF or typed notes." }, 400);
  }
  if (def.needs === "topic-or-material" && !hasMaterial && !body.topic) {
    return json({ error: "Pick some study material or type a topic first." }, 400);
  }

  const request_text =
    body.tool === "chat" ? (body.message ?? "") : toolPrompt(body.tool, { topic: body.topic, subject, hasMaterial });
  // What the student sees in the history: their own words, not the full prompt.
  const visible =
    body.tool === "chat"
      ? (body.message ?? "")
      : [def.label, body.topic, image ? (body.imageName ?? "Image") : null].filter(Boolean).join(" · ");

  try {
    const history = conversation ? await recentMessages(supabase, conversation.id) : [];
    const isNew = !conversation;
    if (!conversation) {
      const detail = body.tool === "chat" ? body.message : body.topic || material.sources[0]?.title || subject || body.imageName;
      conversation = await openConversation(supabase, {
        title: conversationTitle(body.tool === "chat" ? "" : def.label, detail),
        selection,
        tool: body.tool,
      });
      if (!conversation) return json({ error: "Couldn't start the conversation." }, 500);
    }
    const conversationId = conversation.id;
    const userMessageId = await saveMessage(supabase, conversationId, "user", visible, {
      tool: body.tool,
      topic: body.topic ?? null,
      image: image ? (body.imageName ?? "Image") : null,
    });

    const current: ModelMessage = image
      ? { role: "user", content: [{ type: "text", text: request_text }, { type: "image", image: image.data, mediaType: image.mediaType }] }
      : { role: "user", content: request_text };
    const instructions = [SYSTEM_INSTRUCTIONS, subject ? `The student is studying ${subject}.` : null, material.text || null]
      .filter(Boolean)
      .join("\n\n");

    let streamError: unknown = null;
    const result = streamText({
      model: aiModel("main"),
      instructions,
      messages: [...history, current],
      maxOutputTokens: 8000,
      abortSignal: request.signal,
      timeout: { totalMs: 280_000 },
      onError: ({ error }) => {
        streamError = error;
      },
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: Event) => {
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            // The browser went away; the answer is still saved below.
          }
        };
        send({ type: "meta", conversationId, sources: material.sources, skipped: material.skipped, privateSkipped: material.privateSkipped });
        let text = "";
        try {
          for await (const part of result.textStream) {
            text += part;
            send({ type: "delta", text: part });
          }
        } catch (error) {
          streamError = error;
        }
        const stopped = request.signal.aborted;
        if (!text.trim()) {
          if (!stopped) {
            console.error("AI chat failed", streamError);
            send({ type: "error", message: "The AI couldn't answer just now. Try again in a moment." });
          }
          // Leave no unanswered question behind: a new conversation goes, an old one loses this question.
          try {
            if (isNew) await supabase.from("ai_conversations").delete().eq("id", conversationId);
            else if (userMessageId) await supabase.from("ai_messages").delete().eq("id", userMessageId);
          } catch (error) {
            console.error("Couldn't tidy up after a failed AI answer", error);
          }
          controller.close();
          return;
        }
        let messageId: string | null = null;
        try {
          messageId = await saveMessage(supabase, conversationId, "assistant", text, {
            tool: body.tool,
            sources: material.sources,
            stopped: stopped || undefined,
          });
        } catch (error) {
          console.error("Couldn't save AI answer", error);
        }
        send({ type: "done", messageId, stopped: stopped || undefined });
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    console.error("AI chat setup failed", error);
    return json({ error: "Couldn't start the AI request. Try again." }, 500);
  }
}
