"use client";

import { Brain, Clock, Ellipsis, ListChecks, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSubjects } from "@/features/subjects/hooks";
import { useTimeZone } from "@/hooks/use-profile";
import { dayKey, formatDayKey } from "@/lib/utilities/dates";
import { formatDuration, pluralize } from "@/lib/utilities/format";
import { parseQuestions, type PracticeAttempt, type PracticeTestRow } from "@/services/revision";
import { useAttempts, useDeleteAttempt, useDeleteTest, useTest, useTests } from "./hooks";
import { maxScore, percent } from "./scoring";
import { TestEditorDialog } from "./test-editor";

export function PracticeRoute() {
  const id = useSearchParams().get("test");
  return id ? <TestDetail id={id} /> : <TestList />;
}

function TestList() {
  const router = useRouter();
  const tests = useTests();
  const attempts = useAttempts();
  const { data: subjects = [] } = useSubjects();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const subjectOf = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const byTest = useMemo(() => {
    const map = new Map<string, PracticeAttempt[]>();
    for (const a of attempts.data ?? []) map.set(a.test_id, [...(map.get(a.test_id) ?? []), a]);
    return map;
  }, [attempts.data]);
  const q = query.trim().toLowerCase();
  const shown = (tests.data ?? []).filter((t) => !q || t.title.toLowerCase().includes(q) || (t.subject_id && subjectOf.get(t.subject_id)?.toLowerCase().includes(q)));

  return (
    <div>
      <PageHeader
        title="Practice tests"
        description="Saved tests you can take again, with your scores over time."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New test
          </Button>
        }
      />
      {tests.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : tests.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
          Your tests couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => tests.refetch()}>
            Try again
          </Button>
        </div>
      ) : !tests.data?.length ? (
        <Empty className="rounded-2xl border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListChecks />
            </EmptyMedia>
            <EmptyTitle>No practice tests yet</EmptyTitle>
            <EmptyDescription>Write your own test, or generate an MCQ quiz or practice test with the AI assistant and save it here.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button onClick={() => setCreating(true)}>
              <Plus /> New test
            </Button>
            <Button asChild variant="outline">
              <Link href="/ai">
                <Brain /> Make with AI
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter tests by title or subject" className="pl-9" aria-label="Filter tests" />
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((t) => (
              <TestCard key={t.id} test={t} subjectName={t.subject_id ? subjectOf.get(t.subject_id) : undefined} attempts={byTest.get(t.id) ?? []} />
            ))}
          </ul>
          {!shown.length && <p className="text-sm text-muted-foreground">No tests match “{query}”.</p>}
        </div>
      )}
      <TestEditorDialog open={creating} onOpenChange={setCreating} onSaved={(t) => router.push(`/practice?test=${t.id}`)} />
    </div>
  );
}

function TestCard({ test, subjectName, attempts }: { test: PracticeTestRow; subjectName?: string; attempts: PracticeAttempt[] }) {
  const questions = parseQuestions(test.questions);
  const best = attempts.reduce<number | null>((b, a) => Math.max(b ?? 0, percent(a.score, a.max_score)), null);
  return (
    <li className="relative flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-soft transition-colors hover:border-primary/40">
      <div className="min-w-0">
        <Link href={`/practice?test=${test.id}`} className="font-semibold after:absolute after:inset-0 focus-visible:outline-none">
          <span className="line-clamp-2">{test.title}</span>
        </Link>
        <p className="truncate text-sm text-muted-foreground">{subjectName ?? "No subject"}</p>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="secondary">{pluralize(questions.length, "question")}</Badge>
        <Badge variant="outline">{pluralize(maxScore(questions), "mark")}</Badge>
        {test.time_limit_seconds && (
          <Badge variant="outline">
            <Clock className="size-3" aria-hidden /> {formatDuration(test.time_limit_seconds)}
          </Badge>
        )}
        {test.source === "ai" && <Badge variant="outline">AI</Badge>}
      </div>
      <p className="text-xs text-muted-foreground">{attempts.length ? `${pluralize(attempts.length, "attempt")} · best ${best}%` : "Not taken yet"}</p>
    </li>
  );
}

function TestDetail({ id }: { id: string }) {
  const router = useRouter();
  const zone = useTimeZone();
  const test = useTest(id);
  const attempts = useAttempts(id);
  const { data: subjects = [] } = useSubjects();
  const remove = useDeleteTest();
  const removeAttempt = useDeleteAttempt();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (test.isPending) return <Skeleton className="h-64 rounded-2xl" />;
  if (test.isError || !test.data) {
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

  const t = test.data;
  const questions = parseQuestions(t.questions);
  const subject = t.subject_id ? subjects.find((s) => s.id === t.subject_id)?.name : undefined;
  const kinds = { mcq: 0, short: 0, long: 0 };
  for (const q of questions) kinds[q.kind] += 1;

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        eyebrow={
          <Link href="/practice" className="hover:text-foreground hover:underline">
            Practice tests
          </Link>
        }
        title={t.title}
        description={
          <>
            {subject ?? "No subject"} · {pluralize(questions.length, "question")} · {pluralize(maxScore(questions), "mark")}
            {t.time_limit_seconds ? ` · ${formatDuration(t.time_limit_seconds)} limit` : " · no time limit"}
          </>
        }
        actions={
          <>
            <Button asChild>
              <Link href={`/practice/take?test=${t.id}`}>
                <Play /> Start test
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Test actions">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil /> Edit test
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                  <Trash2 /> Delete test
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <section className="rounded-2xl border bg-card p-5 shadow-soft">
        <h2 className="mb-1 font-semibold">About this test</h2>
        {t.description && <p className="mb-2 text-sm whitespace-pre-wrap text-muted-foreground">{t.description}</p>}
        <p className="text-sm text-muted-foreground">
          {[kinds.mcq && pluralize(kinds.mcq, "multiple-choice question"), kinds.short && pluralize(kinds.short, "short answer"), kinds.long && pluralize(kinds.long, "long answer")].filter(Boolean).join(" · ")}
          {kinds.short + kinds.long > 0 && ". You mark written answers yourself against the model answers."}
        </p>
      </section>

      <section className="rounded-2xl border bg-card p-5 shadow-soft">
        <h2 className="mb-3 font-semibold">Your attempts</h2>
        {attempts.isPending ? (
          <Skeleton className="h-24 rounded-xl" />
        ) : !attempts.data?.length ? (
          <p className="text-sm text-muted-foreground">You haven&apos;t taken this test yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead className="text-right">Time</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attempts.data.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{formatDayKey(dayKey(a.completed_at ?? a.created_at, zone), { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</TableCell>
                  <TableCell className="text-right tabular">
                    {a.score} / {a.max_score} · {percent(a.score, a.max_score)}%
                  </TableCell>
                  <TableCell className="text-right tabular">{a.duration_seconds != null ? formatDuration(a.duration_seconds, { showSeconds: a.duration_seconds < 600 }) : "—"}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label="Delete attempt"
                      onClick={() => removeAttempt.mutate(a.id, { onSuccess: () => toast.success("Attempt deleted") })}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <TestEditorDialog open={editing} onOpenChange={setEditing} test={t} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this test?"
        description="The test and all its attempts are deleted permanently. This can't be undone."
        confirmLabel="Delete test"
        destructive
        onConfirm={() =>
          remove.mutateAsync(t.id).then(() => {
            toast.success("Test deleted");
            router.push("/practice");
          })
        }
      />
    </div>
  );
}
