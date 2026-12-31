"use client";

import { CalendarPlus, Check, ChevronLeft, ChevronRight, Eye, RotateCcw, Shuffle, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useCreateTasks, useTasks } from "@/features/planner/hooks";
import { useSubjects } from "@/features/subjects/hooks";
import type { FlashcardResult, McqResult, PracticeTest, StructuredResult, StudyPlan } from "@/lib/ai/tools";
import { formatDayKey } from "@/lib/utilities/dates";
import { pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";

import { fromAi } from "@/features/practice/scoring";

import { Markdown } from "./markdown";
import { SaveDeckButton, SaveTestButton } from "./save-revision";

const letter = (i: number) => String.fromCharCode(65 + i);

function McqQuiz({ data }: { data: McqResult }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => data.questions.map(() => null));
  const [submitted, setSubmitted] = useState(false);
  const score = answers.reduce<number>((sum, a, i) => sum + (a === data.questions[i].answerIndex ? 1 : 0), 0);
  const answered = answers.filter((a) => a !== null).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{data.title}</h3>
        {submitted ? (
          <Badge className="text-sm">
            Score {score} / {data.questions.length}
          </Badge>
        ) : (
          <span className="text-sm text-muted-foreground">
            {answered} of {data.questions.length} answered
          </span>
        )}
      </div>
      <ol className="space-y-4">
        {data.questions.map((q, i) => (
          <li key={i} className="rounded-xl border p-4">
            <div className="mb-3 text-sm font-medium">
              <Markdown text={`${i + 1}. ${q.question}`} />
            </div>
            <div role="radiogroup" aria-label={`Question ${i + 1}`} className="grid gap-2">
              {q.options.map((option, j) => {
                const chosen = answers[i] === j;
                const correct = submitted && j === q.answerIndex;
                const wrong = submitted && chosen && j !== q.answerIndex;
                return (
                  <button
                    key={j}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    disabled={submitted}
                    onClick={() => setAnswers((list) => list.map((a, k) => (k === i ? j : a)))}
                    className={cn(
                      "flex items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                      !submitted && "hover:bg-accent",
                      chosen && !submitted && "border-primary bg-primary/10",
                      correct && "border-emerald-500 bg-emerald-500/10",
                      wrong && "border-destructive bg-destructive/10",
                    )}
                  >
                    <span className="mt-0.5 font-semibold text-muted-foreground">{letter(j)}</span>
                    <span className="min-w-0 flex-1">{option}</span>
                    {correct && <Check className="size-4 shrink-0 text-emerald-600" aria-label="Correct answer" />}
                    {wrong && <X className="size-4 shrink-0 text-destructive" aria-label="Your answer" />}
                  </button>
                );
              })}
            </div>
            {submitted && <p className="mt-3 text-sm text-muted-foreground">{q.explanation}</p>}
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        {submitted ? (
          <Button
            variant="outline"
            onClick={() => {
              setAnswers(data.questions.map(() => null));
              setSubmitted(false);
            }}
          >
            <RotateCcw />
            Try again
          </Button>
        ) : (
          <Button onClick={() => setSubmitted(true)} disabled={answered === 0}>
            Check answers
          </Button>
        )}
      </div>
    </div>
  );
}

function FlashcardDeck({ data }: { data: FlashcardResult }) {
  const [order, setOrder] = useState(() => data.cards.map((_, i) => i));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<number>>(() => new Set());
  const card = data.cards[order[index]];

  const go = (delta: number) => {
    setIndex((i) => Math.min(order.length - 1, Math.max(0, i + delta)));
    setFlipped(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{data.title}</h3>
        <span className="text-sm text-muted-foreground">
          Card {index + 1} of {order.length} · {known.size} known
        </span>
      </div>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? "Show question" : "Show answer"}
        className="flex min-h-48 w-full flex-col items-center justify-center gap-2 rounded-2xl border bg-card p-6 text-center shadow-sm transition-colors hover:bg-accent/50"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{flipped ? "Answer" : "Question"}</span>
        <Markdown text={flipped ? card.back : card.front} className={cn(!flipped && "text-base font-medium")} />
        {!flipped && <span className="text-xs text-muted-foreground">Tap to flip</span>}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button variant="outline" size="icon" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous card">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" onClick={() => go(1)} disabled={index === order.length - 1} aria-label="Next card">
            <ChevronRight />
          </Button>
        </div>
        <div className="flex gap-2">
          <Button
            variant={known.has(order[index]) ? "secondary" : "outline"}
            onClick={() =>
              setKnown((set) => {
                const next = new Set(set);
                if (next.has(order[index])) next.delete(order[index]);
                else next.add(order[index]);
                return next;
              })
            }
          >
            <Check />
            {known.has(order[index]) ? "Known" : "I know this"}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setOrder((o) => [...o].sort(() => Math.random() - 0.5));
              setIndex(0);
              setFlipped(false);
            }}
          >
            <Shuffle />
            Shuffle
          </Button>
        </div>
      </div>
    </div>
  );
}

function PracticeTestView({ data }: { data: PracticeTest }) {
  const [choices, setChoices] = useState<Record<number, number>>({});
  const [written, setWritten] = useState<Record<number, string>>({});
  const [revealed, setRevealed] = useState(false);
  const total = data.questions.reduce((sum, q) => sum + q.marks, 0);
  const mcqScore = data.questions.reduce((sum, q, i) => sum + (q.kind === "mcq" && choices[i] === q.answerIndex ? q.marks : 0), 0);
  const mcqTotal = data.questions.reduce((sum, q) => sum + (q.kind === "mcq" ? q.marks : 0), 0);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold">{data.title}</h3>
        <p className="text-sm text-muted-foreground">
          {data.instructions} · {pluralize(total, "mark")}
        </p>
      </div>
      <ol className="space-y-4">
        {data.questions.map((q, i) => (
          <li key={i} className="rounded-xl border p-4">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div className="text-sm font-medium">
                <Markdown text={`${i + 1}. ${q.question}`} />
              </div>
              <Badge variant="outline" className="shrink-0">
                {pluralize(q.marks, "mark")}
              </Badge>
            </div>
            {q.kind === "mcq" ? (
              <div className="grid gap-2">
                {q.options.map((option, j) => (
                  <button
                    key={j}
                    type="button"
                    disabled={revealed}
                    onClick={() => setChoices((c) => ({ ...c, [i]: j }))}
                    className={cn(
                      "flex gap-3 rounded-lg border px-3 py-2 text-left text-sm",
                      !revealed && "hover:bg-accent",
                      choices[i] === j && !revealed && "border-primary bg-primary/10",
                      revealed && j === q.answerIndex && "border-emerald-500 bg-emerald-500/10",
                      revealed && choices[i] === j && j !== q.answerIndex && "border-destructive bg-destructive/10",
                    )}
                  >
                    <span className="font-semibold text-muted-foreground">{letter(j)}</span>
                    {option}
                  </button>
                ))}
              </div>
            ) : (
              <Textarea
                value={written[i] ?? ""}
                onChange={(e) => setWritten((w) => ({ ...w, [i]: e.target.value }))}
                placeholder="Write your answer, then compare it with the model answer."
                rows={q.kind === "long" ? 6 : 3}
                aria-label={`Answer to question ${i + 1}`}
              />
            )}
            {revealed && (
              <div className="mt-3 rounded-lg bg-muted/60 p-3 text-sm">
                <div className="mb-1 font-medium">Model answer</div>
                <Markdown text={`${q.kind === "mcq" ? `**${letter(q.answerIndex)}.** ` : ""}${q.modelAnswer}`} />
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={revealed ? "outline" : "default"} onClick={() => setRevealed((r) => !r)}>
          <Eye />
          {revealed ? "Hide answers" : "Show model answers"}
        </Button>
        {revealed && mcqTotal > 0 && (
          <span className="text-sm text-muted-foreground">
            Multiple choice: {mcqScore} / {mcqTotal} marks. Mark written answers yourself against the model answers.
          </span>
        )}
      </div>
    </div>
  );
}

const PLAN_TASK_TYPE = { study: "study", revision: "revision", reading: "reading", assignment: "assignment" } as const;

function StudyPlanView({ data, subjectId }: { data: StudyPlan; subjectId: string | null }) {
  const subjects = useSubjects();
  const create = useCreateTasks();
  const existing = useTasks();
  const [picked, setPicked] = useState<Set<number>>(() => new Set(data.sessions.map((_, i) => i)));
  const [subject, setSubject] = useState<string | null>(subjectId);
  const [justAdded, setJustAdded] = useState(false);
  // Sessions already added from a plan like this one (so a reload doesn't add them twice).
  const alreadyIn = useMemo(() => {
    const keys = new Set((existing.data ?? []).filter((t) => t.source === "ai_plan").map((t) => `${t.due_date}|${t.title}`));
    return data.sessions.length > 0 && data.sessions.every((s) => keys.has(`${s.date}|${s.title.slice(0, 300)}`));
  }, [existing.data, data.sessions]);
  const added = justAdded || alreadyIn;
  const days = useMemo(() => {
    const map = new Map<string, { s: StudyPlan["sessions"][number]; i: number }[]>();
    data.sessions.forEach((s, i) => map.set(s.date, [...(map.get(s.date) ?? []), { s, i }]));
    return [...map.entries()];
  }, [data.sessions]);
  const totalMinutes = data.sessions.reduce((sum, s) => sum + s.minutes, 0);

  async function addToPlanner() {
    const rows = data.sessions
      .filter((_, i) => picked.has(i))
      .map((s) => ({
        title: s.title.slice(0, 300),
        description: s.details ? s.details.slice(0, 5000) : null,
        task_type: PLAN_TASK_TYPE[s.kind],
        due_date: s.date,
        estimated_minutes: s.minutes,
        subject_id: subject,
        priority: 2,
        source: "ai_plan",
      }));
    await create.mutateAsync(rows);
    setJustAdded(true);
    toast.success(`Added ${pluralize(rows.length, "task")} to your planner`);
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold">{data.title}</h3>
        <p className="text-sm text-muted-foreground">{data.overview}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {pluralize(data.sessions.length, "session")} over {pluralize(days.length, "day")} · about {totalMinutes < 90 ? `${totalMinutes} minutes` : pluralize(Math.round(totalMinutes / 60), "hour")} in all
        </p>
      </div>
      <ol className="space-y-3">
        {days.map(([date, items]) => (
          <li key={date} className="rounded-xl border p-3">
            <div className="mb-2 text-sm font-semibold">{formatDayKey(date, { weekday: "short", day: "numeric", month: "short" })}</div>
            <ul className="space-y-2">
              {items.map(({ s, i }) => (
                <li key={i}>
                  <label className="flex cursor-pointer items-start gap-3">
                    <Checkbox
                      className="mt-0.5"
                      checked={picked.has(i)}
                      disabled={added}
                      onCheckedChange={() =>
                        setPicked((set) => {
                          const next = new Set(set);
                          if (next.has(i)) next.delete(i);
                          else next.add(i);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{s.title}</span>
                      <span className="text-muted-foreground"> · {s.minutes} min · {s.kind}</span>
                      {s.details && <span className="block text-muted-foreground">{s.details}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {added ? (
        <Button asChild variant="outline">
          <Link href="/planner">{justAdded ? "Open the planner" : "Already in your planner · Open it"}</Link>
        </Button>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="plan-subject" className="text-xs">
              Subject for these tasks
            </Label>
            <Select value={subject ?? "__none__"} onValueChange={(v) => setSubject(v === "__none__" ? null : v)}>
              <SelectTrigger id="plan-subject" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No subject</SelectItem>
                {(subjects.data ?? [])
                  .filter((s) => !s.is_archived)
                  .map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => void addToPlanner()} disabled={!picked.size || create.isPending}>
            {create.isPending ? <Spinner /> : <CalendarPlus />}
            Add {pluralize(picked.size, "task")} to planner
          </Button>
        </div>
      )}
    </div>
  );
}

export function StructuredView({ result, subjectId, messageId }: { result: StructuredResult; subjectId: string | null; messageId?: string }) {
  if (result.tool === "study_plan") return <StudyPlanView data={result.data} subjectId={subjectId} />;
  return (
    <div className="space-y-4">
      {result.tool === "mcq" && <McqQuiz data={result.data} />}
      {result.tool === "flashcards" && <FlashcardDeck data={result.data} />}
      {result.tool === "practice_test" && <PracticeTestView data={result.data} />}
      {messageId && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {result.tool === "flashcards" && <SaveDeckButton messageId={messageId} title={result.data.title} cards={result.data.cards} subjectId={subjectId} />}
          {result.tool === "mcq" && (
            <SaveTestButton messageId={messageId} title={result.data.title} questions={fromAi(result.data.questions.map((q) => ({ ...q, kind: "mcq" as const })))} subjectId={subjectId} />
          )}
          {result.tool === "practice_test" && (
            <SaveTestButton messageId={messageId} title={result.data.title} description={result.data.instructions} questions={fromAi(result.data.questions)} subjectId={subjectId} />
          )}
        </div>
      )}
    </div>
  );
}
