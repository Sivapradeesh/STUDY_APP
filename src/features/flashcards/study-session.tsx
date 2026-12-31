"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Layers, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Markdown } from "@/features/ai/markdown";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { formatInterval, RATING_LABELS, schedule, type CardState, type Rating } from "@/lib/domain/srs";
import { pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { reviewCard, type Flashcard } from "@/services/revision";
import { useDeck, useStudyQueue } from "./hooks";

/** Cards rated Again or Hard come back in the same session when due within this window. */
const SAME_SESSION_MINUTES = 20;

const RATING_STYLE: Record<Rating, string> = {
  1: "border-destructive/40 hover:bg-destructive/10",
  2: "border-amber-500/40 hover:bg-amber-500/10",
  3: "border-primary/40 hover:bg-primary/10",
  4: "border-sky-500/40 hover:bg-sky-500/10",
};

export function StudyRoute() {
  const deckId = useSearchParams().get("deck");
  const [round, setRound] = useState(0);
  return <StudySession key={`${deckId}-${round}`} deckId={deckId} round={round} onAgain={() => setRound((r) => r + 1)} />;
}

function StudySession({ deckId, round, onAgain }: { deckId: string | null; round: number; onAgain: () => void }) {
  const queryClient = useQueryClient();
  const deck = useDeck(deckId);
  const initial = useStudyQueue(deckId, round);
  const [queue, setQueue] = useState<Flashcard[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tally, setTally] = useState({ reviewed: 0, again: 0 });
  const [seen, setSeen] = useState(0);
  const shownAt = useRef(0);

  if (queue === null && initial.data) {
    setQueue(initial.data);
    setSeen(initial.data.length);
  }

  const card = queue?.[0];

  useEffect(() => {
    if (card) shownAt.current = performance.now();
  }, [card]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!card || busy) return;
      setBusy(true);
      try {
        const updated = await reviewCard(getSupabase(), card.id, rating, performance.now() - shownAt.current);
        const minutesUntilDue = (Date.parse(updated.due_at) - Date.now()) / 60_000;
        setQueue((q) => {
          const rest = (q ?? []).slice(1);
          // A card still being learned comes back at the end of this session.
          return minutesUntilDue <= SAME_SESSION_MINUTES ? [...rest, updated] : rest;
        });
        setTally((t) => ({ reviewed: t.reviewed + 1, again: t.again + (rating === 1 ? 1 : 0) }));
        setFlipped(false);
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setBusy(false);
      }
    },
    [card, busy],
  );

  // Space flips, 1 to 4 rate once the answer is showing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable=true]")) return;
      if (e.code === "Space" || e.key === "Enter") {
        if (!flipped) {
          e.preventDefault();
          setFlipped(true);
        }
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void rate(Number(e.key) as Rating);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate]);

  // Lists and counts reflect the reviews when leaving.
  useEffect(
    () => () => {
      void queryClient.invalidateQueries({ queryKey: qk.decks });
      void queryClient.invalidateQueries({ queryKey: ["flashcards"] });
    },
    [queryClient],
  );

  const backHref = deckId ? `/flashcards?deck=${deckId}` : "/flashcards";
  const title = deckId ? (deck.data?.name ?? "Deck") : "All decks";

  if (initial.isPending || queue === null) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }
  if (initial.isError) {
    return (
      <div role="alert" className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
        Cards couldn&apos;t be loaded.
        <Button variant="outline" size="sm" onClick={() => initial.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!card) {
    const accuracy = tally.reviewed ? Math.round(((tally.reviewed - tally.again) / tally.reviewed) * 100) : 0;
    return (
      <Empty className="mx-auto max-w-2xl rounded-2xl border border-dashed py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">{tally.reviewed ? <CheckCircle2 /> : <Layers />}</EmptyMedia>
          <EmptyTitle>{tally.reviewed ? "Session complete" : "Nothing to study right now"}</EmptyTitle>
          <EmptyDescription>
            {tally.reviewed
              ? `${pluralize(tally.reviewed, "review")} · ${accuracy}% remembered. Cards come back when they're due.`
              : "No cards are due and there are no new cards. Come back later or add more cards."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button asChild variant="outline">
            <Link href={backHref}>
              <ArrowLeft /> Back
            </Link>
          </Button>
          {tally.reviewed > 0 && (
            <Button onClick={onAgain}>
              <RotateCcw /> Check for more
            </Button>
          )}
        </EmptyContent>
      </Empty>
    );
  }

  const preview = (rating: Rating) =>
    formatInterval(schedule({ state: card.state as CardState, ease_factor: card.ease_factor, interval_days: card.interval_days, repetitions: card.repetitions, lapses: card.lapses }, rating).dueInMinutes);
  const remaining = queue.length;
  const done = Math.min(tally.reviewed, seen);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={backHref}>
            <ArrowLeft /> {title}
          </Link>
        </Button>
        <span className="text-sm text-muted-foreground tabular">
          {remaining} left · {tally.reviewed} reviewed
        </span>
      </div>
      <Progress value={seen ? (done / (done + remaining)) * 100 : 0} aria-label="Session progress" />

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? "Showing the answer" : "Show the answer"}
        className="flex min-h-72 w-full flex-col items-center justify-center gap-4 rounded-2xl border bg-card p-6 text-center shadow-soft transition-colors hover:bg-accent/40 sm:p-10"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {card.state === "new" ? "New card" : card.state === "review" ? "Review" : "Learning"}
        </span>
        <Markdown text={card.front} className="text-lg font-medium" />
        {flipped ? (
          <>
            <hr className="w-24 border-border" />
            <Markdown text={card.back} />
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            Tap or press <Kbd>Space</Kbd> to show the answer
          </span>
        )}
      </button>

      {flipped ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="How well did you remember?">
          {([1, 2, 3, 4] as Rating[]).map((r) => (
            <Button key={r} variant="outline" disabled={busy} onClick={() => void rate(r)} className={cn("h-auto flex-col gap-0.5 py-2.5", RATING_STYLE[r])}>
              <span className="font-medium">{RATING_LABELS[r]}</span>
              <span className="text-xs text-muted-foreground">
                {preview(r)} · <Kbd className="h-4 min-w-4 px-1 text-[10px]">{r}</Kbd>
              </span>
            </Button>
          ))}
        </div>
      ) : (
        <Button className="w-full" size="lg" onClick={() => setFlipped(true)}>
          Show answer
        </Button>
      )}
    </div>
  );
}
