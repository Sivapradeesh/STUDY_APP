"use client";

import { ArrowLeft, CheckCircle2, Clock, RotateCcw, Send } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/features/ai/markdown";
import { formatClock, pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { parseQuestions, type AttemptAnswers, type PracticeTestRow, type TestQuestion } from "@/services/revision";
import { useSaveAttempt, useTest } from "./hooks";
import { percent, scoreAttempt } from "./scoring";

const letter = (i: number) => String.fromCharCode(65 + i);

type Draft = { startedAt: string; answers: AttemptAnswers };
/** Answers in progress live in this tab only (sessionStorage), so a reload doesn't lose them. */
const draftKey = (testId: string) => `pulsera:test-draft:${testId}`;

function readDraft(testId: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(draftKey(testId));
    const parsed = raw ? (JSON.parse(raw) as Draft) : null;
    return parsed && typeof parsed.startedAt === "string" && parsed.answers && typeof parsed.answers === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function TakeTestRoute() {
  const id = useSearchParams().get("test");
  const test = useTest(id);
  const [round, setRound] = useState(0);

  if (!id || (!test.isPending && !test.data)) {
    return (
      <Empty className="rounded-2xl border border-dashed py-16">
        <EmptyHeader>
          <EmptyTitle>Test not found</EmptyTitle>
          <EmptyDescription>It may have been deleted.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/practice">All tests</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  if (test.isPending || !test.data) return <Skeleton className="mx-auto h-96 max-w-3xl rounded-2xl" />;
  return <TakeTest key={`${test.data.id}-${round}`} test={test.data} onRetake={() => setRound((r) => r + 1)} />;
}

function TakeTest({ test, onRetake }: { test: PracticeTestRow; onRetake: () => void }) {
  const questions = useMemo(() => parseQuestions(test.questions), [test.questions]);
  const save = useSaveAttempt();
  const [draft, setDraft] = useState<Draft>(() => readDraft(test.id) ?? { startedAt: new Date().toISOString(), answers: {} });
  const [phase, setPhase] = useState<"answering" | "marking" | "done">("answering");
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [result, setResult] = useState<{ score: number; max: number; seconds: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [submittedAt, setSubmittedAt] = useState<number | null>(null);
  const hasWritten = questions.some((q) => q.kind !== "mcq");
  const limitMs = test.time_limit_seconds ? test.time_limit_seconds * 1000 : null;
  const startMs = Date.parse(draft.startedAt);
  const elapsedMs = (submittedAt ?? now) - startMs;
  const leftMs = limitMs ? Math.max(0, limitMs - elapsedMs) : null;

  useEffect(() => {
    if (phase === "done") sessionStorage.removeItem(draftKey(test.id));
    else sessionStorage.setItem(draftKey(test.id), JSON.stringify(draft));
  }, [draft, phase, test.id]);


  const answer = (q: TestQuestion, change: AttemptAnswers[string]) => setDraft((d) => ({ ...d, answers: { ...d.answers, [q.id]: { ...d.answers[q.id], ...change } } }));

  const finish = useCallback(
    async (answers: AttemptAnswers, end: number) => {
      const { score, max } = scoreAttempt(questions, answers);
      const seconds = Math.max(0, Math.round((end - Date.parse(draft.startedAt)) / 1000));
      await save.mutateAsync({ test_id: test.id, answers, score, max_score: max, started_at: draft.startedAt, duration_seconds: seconds });
      setResult({ score, max, seconds });
      setPhase("done");
    },
    [questions, draft.startedAt, save, test.id],
  );

  const submit = useCallback(() => {
    const end = Date.now();
    setSubmittedAt(end);
    setPhase("marking");
    if (!hasWritten) {
      void finish(draft.answers, end).catch(() => {
        setSubmittedAt(null);
        setPhase("answering");
      });
    }
  }, [hasWritten, finish, draft.answers]);
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  useEffect(() => {
    if (phase !== "answering") return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      // Time's up: hand in what's there.
      if (limitMs && t - startMs >= limitMs) submitRef.current();
    }, 1000);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [phase, limitMs, startMs]);

  const answered = questions.filter((q) => {
    const a = draft.answers[q.id];
    return q.kind === "mcq" ? a?.choice != null : !!a?.text?.trim();
  }).length;
  const unmarked = questions.filter((q) => q.kind !== "mcq" && draft.answers[q.id]?.awarded == null).length;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="sticky top-14 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:top-16">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href={`/practice?test=${test.id}`}>
              <ArrowLeft /> <span className="truncate">{test.title}</span>
            </Link>
          </Button>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {phase === "answering" && (
            <>
              <span className="text-muted-foreground tabular">
                {answered} / {questions.length} answered
              </span>
              {leftMs != null && (
                <Badge variant={leftMs < 60_000 ? "destructive" : "outline"} className="tabular" aria-live="polite">
                  <Clock className="size-3" aria-hidden /> {formatClock(Math.ceil(leftMs / 1000))}
                </Badge>
              )}
              <Button size="sm" onClick={() => (answered < questions.length ? setConfirmSubmit(true) : submit())}>
                <Send /> Submit
              </Button>
            </>
          )}
          {phase === "marking" && (
            <Button size="sm" disabled={save.isPending} onClick={() => void finish(draft.answers, submittedAt ?? Date.now())}>
              {save.isPending ? <Spinner /> : <CheckCircle2 />} Save result{unmarked ? ` (${unmarked} unmarked = 0)` : ""}
            </Button>
          )}
        </div>
      </div>

      {phase === "done" && result && (
        <section className="rounded-2xl border bg-card p-6 text-center shadow-soft" aria-live="polite">
          <p className="text-sm text-muted-foreground">Your score</p>
          <p className="text-4xl font-semibold tracking-tight tabular">
            {result.score} / {result.max}
          </p>
          <p className="text-muted-foreground">
            {percent(result.score, result.max)}% · {formatClock(result.seconds)}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button onClick={onRetake}>
              <RotateCcw /> Take again
            </Button>
            <Button asChild variant="outline">
              <Link href={`/practice?test=${test.id}`}>See all attempts</Link>
            </Button>
          </div>
        </section>
      )}

      {phase === "marking" && (
        <p className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
          Multiple choice is marked. For each written answer, compare it with the model answer and choose the marks you earned, then save.
        </p>
      )}
      {phase === "answering" && test.description && <p className="text-sm whitespace-pre-wrap text-muted-foreground">{test.description}</p>}

      <ol className="space-y-4">
        {questions.map((q, i) => {
          const a = draft.answers[q.id];
          const reveal = phase !== "answering";
          return (
            <li key={q.id} className="rounded-2xl border bg-card p-4 shadow-soft sm:p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="text-sm font-medium">
                  <Markdown text={`${i + 1}. ${q.question}`} />
                </div>
                <Badge variant="outline" className="shrink-0">
                  {pluralize(q.marks, "mark")}
                </Badge>
              </div>
              {q.kind === "mcq" ? (
                <div className="grid gap-2" role="radiogroup" aria-label={`Question ${i + 1} options`}>
                  {q.options.map((option, j) => (
                    <button
                      key={j}
                      type="button"
                      role="radio"
                      aria-checked={a?.choice === j}
                      disabled={reveal}
                      onClick={() => answer(q, { choice: j })}
                      className={cn(
                        "flex gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                        !reveal && "hover:bg-accent",
                        a?.choice === j && !reveal && "border-primary bg-primary/10",
                        reveal && j === q.answerIndex && "border-emerald-500 bg-emerald-500/10",
                        reveal && a?.choice === j && j !== q.answerIndex && "border-destructive bg-destructive/10",
                      )}
                    >
                      <span className="font-semibold text-muted-foreground">{letter(j)}</span>
                      {option}
                    </button>
                  ))}
                </div>
              ) : (
                <Textarea
                  value={a?.text ?? ""}
                  readOnly={reveal}
                  onChange={(e) => answer(q, { text: e.target.value })}
                  placeholder="Write your answer"
                  rows={q.kind === "long" ? 7 : 3}
                  aria-label={`Answer to question ${i + 1}`}
                />
              )}
              {reveal && (q.modelAnswer || q.kind === "mcq") && (
                <div className="mt-3 rounded-lg bg-muted/60 p-3 text-sm">
                  <div className="mb-1 font-medium">{q.kind === "mcq" ? `Answer: ${letter(q.answerIndex)}` : "Model answer"}</div>
                  {q.modelAnswer && <Markdown text={q.modelAnswer} />}
                </div>
              )}
              {reveal && q.kind !== "mcq" && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Marks earned:</span>
                  {Array.from({ length: Math.min(q.marks, 20) + 1 }, (_, m) => m).map((m) => (
                    <Button
                      key={m}
                      size="sm"
                      variant={a?.awarded === m ? "default" : "outline"}
                      className="h-8 min-w-8 px-2"
                      disabled={phase === "done"}
                      onClick={() => answer(q, { awarded: m })}
                      aria-pressed={a?.awarded === m}
                    >
                      {m}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <ConfirmDialog
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        title="Submit now?"
        description={`${pluralize(questions.length - answered, "question")} still unanswered. Unanswered questions score 0.`}
        confirmLabel="Submit"
        onConfirm={submit}
      />
    </div>
  );
}
