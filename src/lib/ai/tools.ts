import { z } from "zod";

/**
 * Everything the AI assistant can do. Shared by the browser (to draw the tool
 * picker) and the server (to build prompts and check requests).
 */
export const AI_TOOL_IDS = [
  "chat",
  "explain",
  "summarize",
  "short_notes",
  "detailed_notes",
  "revision_notes",
  "important_questions",
  "mcq",
  "flashcards",
  "practice_test",
  "study_plan",
  "explain_image",
] as const;
export type AiToolId = (typeof AI_TOOL_IDS)[number];

export type AiToolDef = {
  id: AiToolId;
  label: string;
  description: string;
  /** Streams Markdown (text) or returns a checked object (structured). */
  output: "text" | "structured";
  /** "required": needs picked material; "topic-or-material": either works. */
  needs: "none" | "material" | "topic-or-material" | "topic" | "image";
  topicLabel?: string;
  topicPlaceholder?: string;
  counts?: number[];
};

export const AI_TOOLS: Record<AiToolId, AiToolDef> = {
  chat: { id: "chat", label: "Ask anything", description: "Chat about your material or any topic", output: "text", needs: "none" },
  explain: {
    id: "explain",
    label: "Explain a concept",
    description: "A clear explanation with examples",
    output: "text",
    needs: "topic",
    topicLabel: "Concept",
    topicPlaceholder: "e.g. Virtualisation vs containers",
  },
  summarize: { id: "summarize", label: "Summarise", description: "The key points of a PDF or notes", output: "text", needs: "material" },
  short_notes: { id: "short_notes", label: "Short notes", description: "Crisp bullet notes", output: "text", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. Cloud service models" },
  detailed_notes: { id: "detailed_notes", label: "Detailed notes", description: "Full notes with headings and examples", output: "text", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. Load balancing" },
  revision_notes: { id: "revision_notes", label: "Revision notes", description: "Last-minute revision sheet", output: "text", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. Unit 2" },
  important_questions: { id: "important_questions", label: "Important questions", description: "Likely exam questions with hints", output: "text", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. Unit 1" },
  mcq: { id: "mcq", label: "MCQs", description: "Multiple-choice quiz you can take here", output: "structured", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. Virtualisation", counts: [5, 10, 15, 20] },
  flashcards: { id: "flashcards", label: "Flashcards", description: "Question-and-answer cards to flip through", output: "structured", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. AWS services", counts: [10, 20, 30] },
  practice_test: { id: "practice_test", label: "Practice test", description: "A mixed test with model answers", output: "structured", needs: "topic-or-material", topicLabel: "Topic (optional with material)", topicPlaceholder: "e.g. Units 1 and 2", counts: [5, 10, 15] },
  study_plan: { id: "study_plan", label: "Study plan", description: "A day-by-day plan you can add to the planner", output: "structured", needs: "topic-or-material", topicLabel: "What are you preparing for?", topicPlaceholder: "e.g. Cloud Computing final exam" },
  explain_image: { id: "explain_image", label: "Explain an image", description: "Diagrams, photos of the board, equations", output: "text", needs: "image", topicLabel: "Question (optional)", topicPlaceholder: "e.g. What does this diagram show?" },
};

export const AI_TOOL_LIST = AI_TOOL_IDS.map((id) => AI_TOOLS[id]);

export const DIFFICULTIES = ["easy", "medium", "hard", "mixed"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// ── Structured results ───────────────────────────────────────────────────────
export const McqResultSchema = z.object({
  title: z.string().describe("Short title for the quiz"),
  questions: z
    .array(
      z.object({
        question: z.string(),
        options: z.array(z.string()).describe("Exactly four answer options, without letters"),
        answerIndex: z.number().int().describe("Index (0-3) of the correct option"),
        explanation: z.string().describe("Why the answer is right, in one or two sentences"),
      }),
    )
    .describe("The questions"),
});
export type McqResult = z.infer<typeof McqResultSchema>;

export const FlashcardResultSchema = z.object({
  title: z.string().describe("Short deck title"),
  cards: z.array(z.object({ front: z.string().describe("Question or term"), back: z.string().describe("Concise answer") })),
});
export type FlashcardResult = z.infer<typeof FlashcardResultSchema>;

export const PracticeTestSchema = z.object({
  title: z.string(),
  instructions: z.string().describe("One or two lines of instructions for the student"),
  questions: z.array(
    z.object({
      kind: z.enum(["mcq", "short", "long"]),
      question: z.string(),
      options: z.array(z.string()).describe("Four options for mcq questions, otherwise an empty list"),
      answerIndex: z.number().int().describe("Correct option index for mcq, otherwise -1"),
      marks: z.number().int(),
      modelAnswer: z.string().describe("A model answer or marking points"),
    }),
  ),
});
export type PracticeTest = z.infer<typeof PracticeTestSchema>;

export const StudyPlanSchema = z.object({
  title: z.string(),
  overview: z.string().describe("Two or three sentences on the approach"),
  sessions: z.array(
    z.object({
      date: z.string().describe("Date as YYYY-MM-DD"),
      title: z.string().describe("What to study, as a short task title"),
      minutes: z.number().int(),
      kind: z.enum(["study", "revision", "reading", "assignment"]),
      details: z.string().describe("One or two lines on how to do it"),
    }),
  ),
});
export type StudyPlan = z.infer<typeof StudyPlanSchema>;

export type StructuredResult =
  | { tool: "mcq"; data: McqResult }
  | { tool: "flashcards"; data: FlashcardResult }
  | { tool: "practice_test"; data: PracticeTest }
  | { tool: "study_plan"; data: StudyPlan };

/** Checks and tidies a model's object so the UI never has to guard against odd shapes. */
export function normaliseStructured(tool: StructuredResult["tool"], raw: unknown): StructuredResult | null {
  if (tool === "mcq") {
    const parsed = McqResultSchema.safeParse(raw);
    if (!parsed.success) return null;
    const questions = parsed.data.questions
      .map((q) => ({ ...q, options: q.options.map((o) => o.trim()).filter(Boolean).slice(0, 6) }))
      .filter((q) => q.question.trim() && q.options.length >= 2 && q.answerIndex >= 0 && q.answerIndex < q.options.length);
    return questions.length ? { tool, data: { ...parsed.data, questions } } : null;
  }
  if (tool === "flashcards") {
    const parsed = FlashcardResultSchema.safeParse(raw);
    if (!parsed.success) return null;
    const cards = parsed.data.cards.filter((c) => c.front.trim() && c.back.trim());
    return cards.length ? { tool, data: { ...parsed.data, cards } } : null;
  }
  if (tool === "practice_test") {
    const parsed = PracticeTestSchema.safeParse(raw);
    if (!parsed.success) return null;
    const questions = parsed.data.questions
      .map((q) => {
        if (q.kind !== "mcq") return { ...q, options: [], answerIndex: -1, marks: Math.max(1, q.marks) };
        const options = q.options.map((o) => o.trim()).filter(Boolean);
        return options.length >= 2 && q.answerIndex >= 0 && q.answerIndex < options.length
          ? { ...q, options, marks: Math.max(1, q.marks) }
          : { ...q, kind: "short" as const, options: [], answerIndex: -1, marks: Math.max(1, q.marks) };
      })
      .filter((q) => q.question.trim());
    return questions.length ? { tool, data: { ...parsed.data, questions } } : null;
  }
  const parsed = StudyPlanSchema.safeParse(raw);
  if (!parsed.success) return null;
  const sessions = parsed.data.sessions
    .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.date) && !Number.isNaN(Date.parse(`${s.date}T00:00:00Z`)) && s.title.trim())
    .map((s) => ({ ...s, minutes: Math.min(600, Math.max(5, Math.round(s.minutes))) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return sessions.length ? { tool, data: { ...parsed.data, sessions } } : null;
}

/** A readable Markdown copy of a structured result, kept in the conversation history. */
export function structuredToMarkdown(result: StructuredResult): string {
  const lines: string[] = [];
  const letter = (i: number) => String.fromCharCode(65 + i);
  if (result.tool === "mcq") {
    lines.push(`## ${result.data.title}`, "");
    result.data.questions.forEach((q, i) => {
      lines.push(`**${i + 1}. ${q.question}**`, "");
      q.options.forEach((o, j) => lines.push(`- ${letter(j)}. ${o}`));
      lines.push("", `*Answer: ${letter(q.answerIndex)}. ${q.explanation}*`, "");
    });
  } else if (result.tool === "flashcards") {
    lines.push(`## ${result.data.title}`, "");
    result.data.cards.forEach((c, i) => lines.push(`**${i + 1}. ${c.front}**`, "", c.back, ""));
  } else if (result.tool === "practice_test") {
    lines.push(`## ${result.data.title}`, "", result.data.instructions, "");
    result.data.questions.forEach((q, i) => {
      lines.push(`**${i + 1}. ${q.question}** (${q.marks} mark${q.marks === 1 ? "" : "s"})`, "");
      q.options.forEach((o, j) => lines.push(`- ${letter(j)}. ${o}`));
      lines.push("", `*Model answer: ${q.kind === "mcq" ? `${letter(q.answerIndex)}. ` : ""}${q.modelAnswer}*`, "");
    });
  } else {
    lines.push(`## ${result.data.title}`, "", result.data.overview, "", "| Date | Task | Minutes |", "|---|---|---|");
    result.data.sessions.forEach((s) => lines.push(`| ${s.date} | ${s.title.replace(/\|/g, "/")} | ${s.minutes} |`));
  }
  return lines.join("\n").trim();
}
