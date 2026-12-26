import { generateText, Output } from "ai";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { SelectionSchema } from "@/lib/ai/context";
import { loadMaterial, subjectName } from "@/lib/ai/material";
import { conversationTitle, SYSTEM_INSTRUCTIONS, toolPrompt } from "@/lib/ai/prompts";
import { aiModel } from "@/lib/ai/provider";
import { guardAiRequest, json, openConversation, saveMessage } from "@/lib/ai/server";
import {
  AI_TOOLS,
  DIFFICULTIES,
  FlashcardResultSchema,
  McqResultSchema,
  normaliseStructured,
  PracticeTestSchema,
  structuredToMarkdown,
  StudyPlanSchema,
} from "@/lib/ai/tools";

export const maxDuration = 300;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;

const Body = z
  .object({
    tool: z.enum(["mcq", "flashcards", "practice_test", "study_plan"]),
    topic: z.string().trim().max(300).nullish(),
    count: z.number().int().min(3).max(30).nullish(),
    difficulty: z.enum(DIFFICULTIES).nullish(),
    selection: SelectionSchema.default({ folderIds: [], documentIds: [], noteIds: [] }),
    plan: z
      .object({
        startDate: z.string().regex(ISO_DATE),
        endDate: z.string().regex(ISO_DATE),
        minutesPerDay: z.number().int().min(15).max(600),
      })
      .nullish(),
  })
  .refine((b) => b.tool !== "study_plan" || !!b.plan, { message: "Choose the plan dates." })
  .refine(
    (b) => {
      if (!b.plan) return true;
      const days = (Date.parse(`${b.plan.endDate}T00:00:00Z`) - Date.parse(`${b.plan.startDate}T00:00:00Z`)) / DAY;
      return days >= 0 && days <= 120;
    },
    { message: "A plan can cover up to 120 days." },
  );

const SCHEMAS = {
  mcq: McqResultSchema,
  flashcards: FlashcardResultSchema,
  practice_test: PracticeTestSchema,
  study_plan: StudyPlanSchema,
} as const;

export async function POST(request: NextRequest) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "That request wasn't valid." }, 400);
  const body = parsed.data;
  const def = AI_TOOLS[body.tool];

  const guard = await guardAiRequest(request, "ai_heavy");
  if (guard instanceof Response) return guard;
  const { supabase } = guard;

  const [material, subject] = await Promise.all([loadMaterial(supabase, body.selection), subjectName(supabase, body.selection.subjectId)]);
  const hasMaterial = material.sources.length > 0;
  if (!hasMaterial && !body.topic) return json({ error: "Pick some study material or type a topic first." }, 400);

  const prompt = toolPrompt(body.tool, {
    topic: body.topic,
    count: body.count,
    difficulty: body.difficulty,
    subject,
    hasMaterial,
    plan: body.plan ?? null,
  });
  const instructions = [SYSTEM_INSTRUCTIONS, subject ? `The student is studying ${subject}.` : null, material.text || null]
    .filter(Boolean)
    .join("\n\n");

  let output: unknown;
  try {
    const result = await generateText({
      model: aiModel("main"),
      instructions,
      prompt,
      output: Output.object({ schema: SCHEMAS[body.tool] }),
      maxOutputTokens: 12_000,
      abortSignal: request.signal,
      timeout: { totalMs: 280_000 },
    });
    output = result.output;
  } catch (error) {
    if (request.signal.aborted) return json({ error: "Stopped." }, 499);
    console.error("AI generation failed", error);
    return json({ error: "The AI couldn't make that just now. Try again in a moment." }, 502);
  }

  const structured = normaliseStructured(body.tool, output);
  if (structured && structured.tool === "study_plan" && body.plan) {
    // Keep only sessions inside the requested dates.
    const { startDate, endDate } = body.plan;
    structured.data.sessions = structured.data.sessions.filter((s) => s.date >= startDate && s.date <= endDate);
  }
  if (!structured || (structured.tool === "study_plan" && !structured.data.sessions.length)) {
    return json({ error: "The AI's answer wasn't usable. Try again, perhaps with a narrower topic." }, 502);
  }

  try {
    const detail = body.topic || material.sources[0]?.title || subject;
    const conversation = await openConversation(supabase, {
      title: conversationTitle(def.label, detail),
      selection: body.selection,
      tool: body.tool,
    });
    if (!conversation) throw new Error("No conversation");
    const visible = [def.label, body.topic, body.count ? `${body.count} items` : null].filter(Boolean).join(" · ");
    await saveMessage(supabase, conversation.id, "user", visible, { tool: body.tool, topic: body.topic ?? null });
    const messageId = await saveMessage(supabase, conversation.id, "assistant", structuredToMarkdown(structured), {
      tool: body.tool,
      structured,
      sources: material.sources,
    });
    return json({
      conversationId: conversation.id,
      messageId,
      result: structured,
      sources: material.sources,
      skipped: material.skipped,
      privateSkipped: material.privateSkipped,
    });
  } catch (error) {
    console.error("Couldn't save AI result", error);
    // The result is still useful even if history couldn't be saved.
    return json({ conversationId: null, messageId: null, result: structured, sources: material.sources, skipped: material.skipped, privateSkipped: material.privateSkipped });
  }
}
