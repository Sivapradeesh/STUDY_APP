"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { SubjectSelect } from "@/features/flashcards/deck-dialog";
import { LIMITS, parseQuestions, type PracticeTestRow, type TestQuestion } from "@/services/revision";
import { questionsJson, useSaveTest } from "./hooks";

const blank = (n: number, kind: TestQuestion["kind"] = "mcq"): TestQuestion => ({
  id: `q${Date.now().toString(36)}${n}`,
  kind,
  question: "",
  options: kind === "mcq" ? ["", "", "", ""] : [],
  answerIndex: kind === "mcq" ? 0 : -1,
  marks: 1,
  modelAnswer: "",
});

/** Problems that would stop the test working, in the order the user meets them. */
export function validateQuestions(questions: TestQuestion[]): string | null {
  if (!questions.length) return "Add at least one question";
  if (questions.length > LIMITS.questions) return `A test can have up to ${LIMITS.questions} questions`;
  for (const [i, q] of questions.entries()) {
    if (!q.question.trim()) return `Question ${i + 1} has no text`;
    if (q.kind === "mcq") {
      const filled = q.options.filter((o) => o.trim());
      if (filled.length < 2) return `Question ${i + 1} needs at least two options`;
      if (!q.options[q.answerIndex]?.trim()) return `Question ${i + 1}: choose which option is correct`;
    }
  }
  return null;
}

/** Drops empty options and re-points the correct answer, so stored tests are clean. */
function tidy(questions: TestQuestion[]): TestQuestion[] {
  return questions.map((q) => {
    if (q.kind !== "mcq") return { ...q, question: q.question.trim(), options: [], answerIndex: -1, modelAnswer: q.modelAnswer.trim() };
    const kept = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
    return { ...q, question: q.question.trim(), options: kept.map((x) => x.o), answerIndex: kept.findIndex((x) => x.i === q.answerIndex), modelAnswer: q.modelAnswer.trim() };
  });
}

export function TestEditorDialog({ open, onOpenChange, test, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; test?: PracticeTestRow | null; onSaved?: (test: PracticeTestRow) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        {open && (
          <Editor
            test={test}
            onDone={(saved) => {
              onOpenChange(false);
              if (saved) onSaved?.(saved);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Editor({ test, onDone }: { test?: PracticeTestRow | null; onDone: (saved?: PracticeTestRow) => void }) {
  const save = useSaveTest();
  const [title, setTitle] = useState(test?.title ?? "");
  const [subjectId, setSubjectId] = useState<string | null>(test?.subject_id ?? null);
  const [description, setDescription] = useState(test?.description ?? "");
  const [minutes, setMinutes] = useState(test?.time_limit_seconds ? String(Math.round(test.time_limit_seconds / 60)) : "");
  const [questions, setQuestions] = useState<TestQuestion[]>(() => {
    const parsed = test ? parseQuestions(test.questions) : [];
    return parsed.length ? parsed.map((q) => (q.kind === "mcq" ? { ...q, options: [...q.options, "", "", "", ""].slice(0, Math.max(4, q.options.length)) } : q)) : [blank(0)];
  });

  const patch = (i: number, change: Partial<TestQuestion>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...change } : q)));
  const move = (i: number, delta: number) =>
    setQuestions((qs) => {
      const next = [...qs];
      const [item] = next.splice(i, 1);
      next.splice(i + delta, 0, item);
      return next;
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return toast.error("Give the test a title");
    const problem = validateQuestions(questions);
    if (problem) return toast.error(problem);
    const limit = Number(minutes);
    if (minutes && (!Number.isFinite(limit) || limit < 1 || limit > 600)) return toast.error("Use a time limit between 1 and 600 minutes, or leave it empty");
    try {
      const saved = await save.mutateAsync({
        id: test?.id,
        values: {
          title: title.trim().slice(0, LIMITS.testTitle),
          subject_id: subjectId,
          description: description.trim() || null,
          time_limit_seconds: minutes ? Math.round(limit) * 60 : null,
          questions: questionsJson(tidy(questions)),
          ...(test ? {} : { source: "manual" }),
        },
      });
      toast.success(test ? "Test saved" : "Test created");
      onDone(saved);
    } catch {
      // Shown by the mutation.
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{test ? "Edit practice test" : "New practice test"}</DialogTitle>
        <DialogDescription>Multiple-choice questions are marked automatically; you mark written answers yourself against your model answer.</DialogDescription>
      </DialogHeader>

      <div className="my-6 grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="test-title">Title</FieldLabel>
            <Input id="test-title" autoFocus maxLength={LIMITS.testTitle} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Unit 1 revision test" />
          </Field>
          <Field>
            <FieldLabel htmlFor="test-subject">Subject</FieldLabel>
            <SubjectSelect id="test-subject" value={subjectId} onChange={setSubjectId} />
          </Field>
          <Field>
            <FieldLabel htmlFor="test-minutes">Time limit (minutes)</FieldLabel>
            <Input id="test-minutes" type="number" inputMode="numeric" min={1} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="No limit" />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="test-description">Instructions</FieldLabel>
            <Textarea id="test-description" rows={2} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
          </Field>
        </div>

        <ol className="space-y-4">
          {questions.map((q, i) => (
            <li key={q.id} className="space-y-3 rounded-xl border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">Question {i + 1}</span>
                <Select
                  value={q.kind}
                  onValueChange={(kind) =>
                    patch(i, kind === "mcq" ? { kind: "mcq", options: q.options.length ? q.options : ["", "", "", ""], answerIndex: Math.max(0, q.answerIndex) } : { kind: kind as "short" | "long" })
                  }
                >
                  <SelectTrigger className="h-8 w-40" aria-label={`Question ${i + 1} type`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mcq">Multiple choice</SelectItem>
                    <SelectItem value="short">Short answer</SelectItem>
                    <SelectItem value="long">Long answer</SelectItem>
                  </SelectContent>
                </Select>
                <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  Marks
                  <Input type="number" min={1} max={100} value={q.marks} onChange={(e) => patch(i, { marks: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} className="h-8 w-16" aria-label={`Marks for question ${i + 1}`} />
                </label>
                <div className="ml-auto flex gap-1">
                  <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    <ArrowUp />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === questions.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    <ArrowDown />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-8" disabled={questions.length === 1} onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))} aria-label="Remove question">
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <Textarea rows={2} value={q.question} onChange={(e) => patch(i, { question: e.target.value })} placeholder="Question" aria-label={`Question ${i + 1} text`} />
              {q.kind === "mcq" && (
                <RadioGroup value={String(q.answerIndex)} onValueChange={(v) => patch(i, { answerIndex: Number(v) })} aria-label="Correct option" className="gap-2">
                  {q.options.map((option, j) => (
                    <div key={j} className="flex items-center gap-2">
                      <RadioGroupItem value={String(j)} aria-label={`Option ${j + 1} is correct`} />
                      <Input
                        value={option}
                        onChange={(e) => patch(i, { options: q.options.map((o, k) => (k === j ? e.target.value : o)) })}
                        placeholder={`Option ${String.fromCharCode(65 + j)}`}
                        className="h-9"
                        aria-label={`Option ${j + 1}`}
                      />
                    </div>
                  ))}
                  <FieldDescription>Select the circle next to the correct option. Empty options are left out.</FieldDescription>
                </RadioGroup>
              )}
              <Textarea rows={2} value={q.modelAnswer} onChange={(e) => patch(i, { modelAnswer: e.target.value })} placeholder={q.kind === "mcq" ? "Explanation (optional)" : "Model answer or marking points"} aria-label={`Model answer for question ${i + 1}`} />
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setQuestions((qs) => [...qs, blank(qs.length, "mcq")])} disabled={questions.length >= LIMITS.questions}>
            <Plus /> Multiple choice
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setQuestions((qs) => [...qs, blank(qs.length, "short")])} disabled={questions.length >= LIMITS.questions}>
            <Plus /> Written answer
          </Button>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner />} {test ? "Save test" : "Create test"}
        </Button>
      </DialogFooter>
    </form>
  );
}
