"use client";

import { CheckCircle2, ChevronRight, Trophy } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ChallengeRow } from "@/services/achievements";
import { challengeInfo } from "./catalogue";
import { useDailyChallenges } from "./hooks";

/** Today's three challenges with live progress (from the database, not estimated). */
export function ChallengeList({ compact = false }: { compact?: boolean }) {
  const challenges = useDailyChallenges();
  if (challenges.isPending) {
    return (
      <div className="grid gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  }
  if (challenges.isError) {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
        Today&apos;s challenges couldn&apos;t be loaded.
        <Button variant="outline" size="sm" onClick={() => challenges.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <ul className="grid gap-2">
      {challenges.data.map((row) => (
        <ChallengeItem key={row.code} row={row} compact={compact} />
      ))}
    </ul>
  );
}

function ChallengeItem({ row, compact }: { row: ChallengeRow; compact: boolean }) {
  const info = challengeInfo(row.code);
  const Icon = row.completed_at ? CheckCircle2 : info.icon;
  const done = !!row.completed_at;
  const shown = Math.min(row.progress, row.target);
  return (
    <li>
      <Link
        href={info.href}
        className={cn("group flex items-center gap-3 rounded-xl border p-3 transition-colors hover:bg-accent/50", done && "border-primary/30 bg-primary/5")}
      >
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", done ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
          <Icon className="size-4.5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span className={cn("font-medium", done && "text-muted-foreground line-through decoration-primary/60")}>{info.title(row.target)}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular">
              {done ? "Done" : `${shown} of ${row.target}${info.unit ? ` ${info.unit}` : ""}`}
            </span>
          </span>
          {!compact || !done ? <Progress value={(shown / row.target) * 100} className="h-1.5" aria-label={`${info.title(row.target)}: ${shown} of ${row.target}`} /> : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
      </Link>
    </li>
  );
}

/** Dashboard card. */
export function ChallengesCard() {
  const challenges = useDailyChallenges();
  const done = challenges.data?.filter((c) => c.completed_at).length ?? 0;
  const total = challenges.data?.length ?? 3;
  return (
    <section aria-labelledby="challenges-heading" className="rounded-2xl border bg-card p-4 shadow-soft sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 id="challenges-heading" className="font-semibold">
            Today&apos;s challenges
          </h2>
          <p className="text-xs text-muted-foreground">{challenges.data ? `${done} of ${total} done · new ones every day` : "Three small goals for today"}</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/achievements">
            <Trophy /> Achievements
          </Link>
        </Button>
      </div>
      <ChallengeList compact />
    </section>
  );
}
