import type { AttemptAnswers, TestQuestion } from "@/services/revision";

export function maxScore(questions: TestQuestion[]): number {
  return Math.max(1, questions.reduce((sum, q) => sum + q.marks, 0));
}

/**
 * Multiple choice is marked automatically; written answers get the marks the
 * student awarded themselves against the model answer (0 when not marked),
 * never more than the question is worth.
 */
export function scoreAttempt(questions: TestQuestion[], answers: AttemptAnswers): { score: number; max: number; unmarked: number } {
  let score = 0;
  let unmarked = 0;
  for (const q of questions) {
    const a = answers[q.id];
    if (q.kind === "mcq") {
      if (a?.choice === q.answerIndex) score += q.marks;
    } else if (a?.awarded == null) {
      unmarked += 1;
    } else {
      score += Math.min(q.marks, Math.max(0, Math.round(a.awarded)));
    }
  }
  return { score, max: maxScore(questions), unmarked };
}

export function percent(score: number, max: number) {
  return max > 0 ? Math.round((score / max) * 100) : 0;
}

/** Converts AI output (quiz or practice test) to stored questions with stable ids. */
export function fromAi(
  questions: { kind?: "mcq" | "short" | "long"; question: string; options?: string[]; answerIndex?: number; marks?: number; modelAnswer?: string; explanation?: string }[],
): TestQuestion[] {
  return questions.map((q, i) => {
    const options = (q.options ?? []).map((o) => o.trim()).filter(Boolean);
    const isMcq = (q.kind ?? "mcq") === "mcq" && options.length >= 2 && q.answerIndex != null && q.answerIndex >= 0 && q.answerIndex < options.length;
    return {
      id: `q${i + 1}`,
      kind: isMcq ? "mcq" : q.kind === "long" ? "long" : "short",
      question: q.question.trim(),
      options: isMcq ? options : [],
      answerIndex: isMcq ? (q.answerIndex as number) : -1,
      marks: Math.min(100, Math.max(1, Math.round(q.marks ?? 1))),
      modelAnswer: (q.modelAnswer ?? q.explanation ?? "").trim(),
    };
  });
}
