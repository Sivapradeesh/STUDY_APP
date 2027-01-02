import { generateText, Output } from "ai";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { aiModel } from "@/lib/ai/provider";
import { decodeImage, guardAiRequest, json } from "@/lib/ai/server";

export const maxDuration = 120;

const Body = z.object({ image: z.string().max(4_500_000) });

const Result = z.object({
  legible: z.boolean().describe("False when the picture has no handwriting that can be read."),
  text: z.string().describe("The handwriting, transcribed."),
});

const INSTRUCTIONS = [
  "You transcribe a student's handwritten notes into typed text.",
  "Write exactly what is written, in the same language, keeping the line breaks and the order of the lines.",
  "Do not correct, summarise, translate, explain or add anything.",
  "Write maths in plain text (for example x^2 + 3x = 10, sqrt(2), a/b), and lists with the same bullets or numbers as the notes.",
  "Leave out doodles, arrows and crossed-out words. If a word can't be read, write [?] in its place.",
].join("\n");

/**
 * Handwriting to text with the configured AI provider. The browser sends only a
 * picture of the selected ink (black on white, no page or note details). The
 * picture is used for this answer and not stored.
 */
export async function POST(request: NextRequest) {
  const guard = await guardAiRequest(request, "ai");
  if (guard instanceof Response) return guard;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  const image = parsed.success ? decodeImage(parsed.data.image) : null;
  if (!image) return json({ error: "The handwriting couldn't be prepared. Select less at a time and try again." }, 400);

  try {
    const result = await generateText({
      model: aiModel("main"),
      instructions: INSTRUCTIONS,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribe this handwriting." },
            { type: "image", image: image.data, mediaType: image.mediaType },
          ],
        },
      ],
      output: Output.object({ schema: Result }),
      maxOutputTokens: 4000,
      maxRetries: 1,
      abortSignal: request.signal,
      timeout: { totalMs: 110_000 },
    });
    const output = result.output;
    const text = output.legible ? output.text.trim() : "";
    if (!text) return json({ error: "No handwriting could be read in the selection." }, 422);
    return json({ text: text.slice(0, 20_000) });
  } catch (error) {
    if (request.signal.aborted) return json({ error: "Stopped." }, 499);
    // Logged without the picture or any text.
    console.error("handwriting recognition failed", { reason: (error as Error)?.name ?? "unknown" });
    return json({ error: "The AI couldn't read the handwriting just now. Try again in a moment." }, 502);
  }
}
