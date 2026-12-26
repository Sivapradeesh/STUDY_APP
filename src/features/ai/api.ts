"use client";

import type { ContextSource, Selection, SkippedItem } from "@/lib/ai/context";
import type { AiToolId, Difficulty, StructuredResult } from "@/lib/ai/tools";

export class AiRequestError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export type AiStatus = { configured: boolean; provider: string | null };

export async function fetchAiStatus(): Promise<AiStatus> {
  const response = await fetch("/api/ai", { cache: "no-store" });
  if (!response.ok) throw new Error("Couldn't check the AI service.");
  return response.json();
}

async function readError(response: Response) {
  const body = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
  return new AiRequestError(body?.error ?? "Something went wrong. Try again.", body?.code, response.status);
}

export type ChatRequest = {
  conversationId?: string | null;
  tool: AiToolId;
  message?: string | null;
  topic?: string | null;
  selection: Selection;
  image?: string | null;
  imageName?: string | null;
};

export type ChatMeta = { conversationId: string; sources: ContextSource[]; skipped: SkippedItem[]; privateSkipped: number };

export type ChatHandlers = {
  onMeta?: (meta: ChatMeta) => void;
  onDelta: (text: string) => void;
};

/** Streams an answer. Resolves when the answer is complete (or stopped); throws on errors. */
export async function streamChat(body: ChatRequest, handlers: ChatHandlers, signal: AbortSignal) {
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) throw await readError(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: { conversationId: string | null; messageId: string | null; stopped: boolean } = { conversationId: null, messageId: null, stopped: false };
  const handle = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as
      | ({ type: "meta" } & ChatMeta)
      | { type: "delta"; text: string }
      | { type: "done"; messageId: string | null; stopped?: boolean }
      | { type: "error"; message: string };
    if (event.type === "meta") {
      result.conversationId = event.conversationId;
      handlers.onMeta?.(event);
    } else if (event.type === "delta") handlers.onDelta(event.text);
    else if (event.type === "done") result = { ...result, messageId: event.messageId, stopped: !!event.stopped };
    else throw new AiRequestError(event.message);
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let index: number;
      while ((index = buffer.indexOf("\n")) >= 0) {
        handle(buffer.slice(0, index));
        buffer = buffer.slice(index + 1);
      }
    }
    handle(buffer);
  } catch (error) {
    if (signal.aborted) return { ...result, stopped: true };
    throw error;
  }
  return result;
}

export type GenerateRequest = {
  tool: "mcq" | "flashcards" | "practice_test" | "study_plan";
  topic?: string | null;
  count?: number | null;
  difficulty?: Difficulty | null;
  selection: Selection;
  plan?: { startDate: string; endDate: string; minutesPerDay: number } | null;
};

export type GenerateResponse = {
  conversationId: string | null;
  messageId: string | null;
  result: StructuredResult;
  sources: ContextSource[];
  skipped: SkippedItem[];
  privateSkipped: number;
};

export async function generateStructured(body: GenerateRequest, signal: AbortSignal): Promise<GenerateResponse> {
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return response.json();
}

const MAX_SIDE = 1600;

/** Shrinks a photo to at most 1600 px as JPEG, so it uploads quickly and stays under the size limit. */
export async function imageToDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new AiRequestError("That image couldn't be opened. Use a JPG, PNG or WebP.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new AiRequestError("Your browser couldn't prepare the image.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
