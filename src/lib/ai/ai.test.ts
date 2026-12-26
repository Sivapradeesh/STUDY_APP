import { describe, expect, it } from "vitest";

import { assembleContext, expandFolders, type MaterialItem } from "./context";
import { conversationTitle, toolPrompt } from "./prompts";
import { normaliseStructured, structuredToMarkdown } from "./tools";

const item = (over: Partial<MaterialItem>): MaterialItem => ({
  type: "document",
  id: "a",
  title: "Doc",
  text: "Virtualisation lets one physical server run many isolated virtual machines.",
  explicit: false,
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

describe("assembleContext", () => {
  it("numbers sources and puts picked items first", () => {
    const ctx = assembleContext([item({ id: "old", title: "Old" }), item({ id: "picked", title: "Picked", explicit: true })]);
    expect(ctx.sources.map((s) => s.title)).toEqual(["Picked", "Old"]);
    expect(ctx.text).toContain('<source n="1" type="document" title="Picked">');
    expect(ctx.text.startsWith("<material>")).toBe(true);
  });

  it("skips items without readable text and explains why", () => {
    const ctx = assembleContext([item({ id: "n", type: "note", title: "Sketch", text: "" })]);
    expect(ctx.sources).toHaveLength(0);
    expect(ctx.text).toBe("");
    expect(ctx.skipped[0]).toMatchObject({ id: "n", reason: expect.stringContaining("no typed text") });
  });

  it("keeps within the budget and marks shortened items", () => {
    const long = "word ".repeat(10_000);
    const ctx = assembleContext([item({ id: "1", text: long }), item({ id: "2", text: long })], 10_000);
    const total = ctx.sources.reduce((sum, s) => sum + s.chars, 0);
    expect(total).toBeLessThanOrEqual(10_000);
    expect(ctx.sources.every((s) => s.truncated)).toBe(true);
  });

  it("escapes titles so material can't break out of its block", () => {
    const ctx = assembleContext([item({ title: 'x"><evil>' })]);
    expect(ctx.text).toContain('title="x&quot;&gt;&lt;evil&gt;"');
  });

  it("drops duplicates", () => {
    expect(assembleContext([item({}), item({})]).sources).toHaveLength(1);
  });
});

describe("expandFolders", () => {
  const folders = [
    { id: "unit1", parent_id: null, is_private: false },
    { id: "labs", parent_id: "unit1", is_private: false },
    { id: "secret", parent_id: "unit1", is_private: true },
    { id: "inside-secret", parent_id: "secret", is_private: false },
  ];
  it("includes subfolders but not private ones", () => {
    const { ids, privateSkipped } = expandFolders(folders, ["unit1"]);
    expect([...ids].sort()).toEqual(["labs", "unit1"]);
    expect(privateSkipped).toBe(1);
  });
  it("includes a private folder picked directly", () => {
    expect([...expandFolders(folders, ["secret"]).ids].sort()).toEqual(["inside-secret", "secret"]);
  });
});

describe("normaliseStructured", () => {
  it("drops broken questions", () => {
    const result = normaliseStructured("mcq", {
      title: "Quiz",
      questions: [
        { question: "Q1", options: ["a", "b", "c", "d"], answerIndex: 2, explanation: "because" },
        { question: "Q2", options: ["a"], answerIndex: 0, explanation: "" },
        { question: "Q3", options: ["a", "b"], answerIndex: 5, explanation: "" },
      ],
    });
    expect(result?.tool).toBe("mcq");
    if (result?.tool === "mcq") expect(result.data.questions.map((q) => q.question)).toEqual(["Q1"]);
  });

  it("turns a bad multiple-choice test question into a short answer", () => {
    const result = normaliseStructured("practice_test", {
      title: "T",
      instructions: "",
      questions: [{ kind: "mcq", question: "Q", options: [], answerIndex: 0, marks: 0, modelAnswer: "A" }],
    });
    if (result?.tool !== "practice_test") throw new Error("expected a test");
    expect(result.data.questions[0]).toMatchObject({ kind: "short", answerIndex: -1, marks: 1 });
  });

  it("sorts plan sessions and rejects bad dates", () => {
    const result = normaliseStructured("study_plan", {
      title: "Plan",
      overview: "",
      sessions: [
        { date: "2027-01-03", title: "B", minutes: 60, kind: "study", details: "" },
        { date: "tomorrow", title: "X", minutes: 60, kind: "study", details: "" },
        { date: "2027-01-02", title: "A", minutes: 2000, kind: "revision", details: "" },
      ],
    });
    if (result?.tool !== "study_plan") throw new Error("expected a plan");
    expect(result.data.sessions.map((s) => s.title)).toEqual(["A", "B"]);
    expect(result.data.sessions[0].minutes).toBe(600);
  });

  it("rejects the wrong shape", () => {
    expect(normaliseStructured("flashcards", { nope: true })).toBeNull();
  });

  it("writes a readable Markdown copy", () => {
    const result = normaliseStructured("flashcards", { title: "Deck", cards: [{ front: "IaaS?", back: "Infrastructure as a service" }] });
    expect(result && structuredToMarkdown(result)).toContain("**1. IaaS?**");
  });
});

describe("prompts", () => {
  it("asks for the chosen count and difficulty", () => {
    const p = toolPrompt("mcq", { topic: "Virtualisation", count: 15, difficulty: "hard", hasMaterial: false });
    expect(p).toContain("15 multiple-choice");
    expect(p).toContain("hard difficulty");
  });
  it("keeps titles short", () => {
    expect(conversationTitle("Summarise", "x".repeat(200)).length).toBeLessThanOrEqual(80);
    expect(conversationTitle("", "  What is   IaaS? ")).toBe("What is IaaS?");
  });
});
