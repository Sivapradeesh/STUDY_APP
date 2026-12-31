import { describe, expect, it } from "vitest";

import { parseQuestions } from "@/services/revision";
import { fromAi, percent, scoreAttempt } from "./scoring";

const questions = fromAi([
  { kind: "mcq", question: "2 + 2?", options: ["3", "4", "5", "6"], answerIndex: 1, marks: 2, modelAnswer: "4" },
  { kind: "short", question: "Define IaaS", marks: 3, modelAnswer: "Infrastructure as a service" },
  { kind: "long", question: "Compare clouds", marks: 5, modelAnswer: "..." },
]);

describe("practice test scoring", () => {
  it("gives stable ids and keeps kinds", () => {
    expect(questions.map((q) => [q.id, q.kind, q.marks])).toEqual([
      ["q1", "mcq", 2],
      ["q2", "short", 3],
      ["q3", "long", 5],
    ]);
  });

  it("turns a broken multiple-choice question into a written one", () => {
    const [q] = fromAi([{ kind: "mcq", question: "Pick", options: ["only one"], answerIndex: 0 }]);
    expect(q).toMatchObject({ kind: "short", options: [], answerIndex: -1, marks: 1 });
  });

  it("marks multiple choice and caps self-marked answers", () => {
    expect(scoreAttempt(questions, { q1: { choice: 1 }, q2: { text: "x", awarded: 9 }, q3: { text: "y" } })).toEqual({ score: 5, max: 10, unmarked: 1 });
    expect(scoreAttempt(questions, { q1: { choice: 0 }, q2: { awarded: -2 }, q3: { awarded: 4 } })).toEqual({ score: 4, max: 10, unmarked: 0 });
    expect(percent(5, 10)).toBe(50);
  });

  it("reads stored questions defensively", () => {
    expect(parseQuestions([{ id: "a", kind: "mcq", question: "Q", options: ["x"], answerIndex: 0 }, { question: "" }, "junk"])).toEqual([
      { id: "a", kind: "short", question: "Q", options: [], answerIndex: -1, marks: 1, modelAnswer: "" },
    ]);
    expect(parseQuestions(null)).toEqual([]);
  });
});
