"use client";

import { Brain, Check, Ellipsis, ImageIcon, Layers, Lightbulb, ListPlus, Pause, Pencil, Play, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { subjectColor } from "@/config/subject-appearance";
import { useUserId } from "@/features/auth/auth-provider";
import { useMoveToTrash, useSubjects } from "@/features/subjects/hooks";
import { cardAccuracy, cardDifficulty, DIFFICULTY_LABEL, type Difficulty } from "@/lib/domain/card-stats";
import { formatInterval } from "@/lib/domain/srs";
import { pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/supabase/errors";
import { type CardInput, type Deck, type DeckSummary, type Flashcard } from "@/services/revision";
import { CardFields, draftFromCard, draftToCard, emptyDraft, removeNoteAssets, type CardDraft } from "./card-fields";
import { DeckDialog } from "./deck-dialog";
import { useAddCards, useCardActions, useCards, useDeck, useDeckSummaries, useDecks } from "./hooks";
import { parseCardText } from "./import";

export function FlashcardsRoute() {
  const deckId = useSearchParams().get("deck");
  return deckId ? <DeckDetail deckId={deckId} /> : <DeckList />;
}

function DeckList() {
  const router = useRouter();
  const decks = useDecks();
  const summaries = useDeckSummaries();
  const { data: subjects = [] } = useSubjects();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");

  const summaryOf = useMemo(() => new Map((summaries.data ?? []).map((s) => [s.deck_id, s])), [summaries.data]);
  const subjectOf = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const totalDue = (summaries.data ?? []).reduce((n, s) => n + s.due_count, 0);
  const totalNew = (summaries.data ?? []).reduce((n, s) => n + s.new_count, 0);
  const shown = (decks.data ?? []).filter((d) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return d.name.toLowerCase().includes(q) || (d.subject_id && subjectOf.get(d.subject_id)?.name.toLowerCase().includes(q));
  });

  return (
    <div>
      <PageHeader
        title="Flashcards"
        description="Decks you review with spaced repetition: cards you find hard come back sooner."
        actions={
          <>
            {totalDue + totalNew > 0 && (
              <Button asChild variant="outline">
                <Link href="/flashcards/study">
                  <Play /> Study all ({totalDue} due{totalNew ? `, ${totalNew} new` : ""})
                </Link>
              </Button>
            )}
            <Button onClick={() => setCreating(true)}>
              <Plus /> New deck
            </Button>
          </>
        }
      />

      {decks.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : decks.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
          Your decks couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => decks.refetch()}>
            Try again
          </Button>
        </div>
      ) : !decks.data?.length ? (
        <Empty className="rounded-2xl border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers />
            </EmptyMedia>
            <EmptyTitle>No flashcard decks yet</EmptyTitle>
            <EmptyDescription>Create a deck and add cards, paste a list, or make flashcards with the AI assistant and save them as a deck.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button onClick={() => setCreating(true)}>
              <Plus /> New deck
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
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter decks by name or subject" className="pl-9" aria-label="Filter decks" />
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((deck) => (
              <DeckCard key={deck.id} deck={deck} summary={summaryOf.get(deck.id)} subjectName={deck.subject_id ? subjectOf.get(deck.subject_id)?.name : undefined} />
            ))}
          </ul>
          {!shown.length && <p className="text-sm text-muted-foreground">No decks match “{query}”.</p>}
        </div>
      )}

      <DeckDialog open={creating} onOpenChange={setCreating} onSaved={(d) => router.push(`/flashcards?deck=${d.id}`)} />
    </div>
  );
}

function DeckCard({ deck, summary, subjectName }: { deck: Deck; summary?: DeckSummary; subjectName?: string }) {
  const total = summary?.total ?? 0;
  const due = summary?.due_count ?? 0;
  const fresh = summary?.new_count ?? 0;
  return (
    <li className="group relative flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-soft transition-colors hover:border-primary/40">
      <div className="flex items-start gap-3">
        <span className={cn("mt-1 size-3 shrink-0 rounded-full", subjectColor(deck.color).swatch)} aria-hidden />
        <div className="min-w-0 flex-1">
          <Link href={`/flashcards?deck=${deck.id}`} className="font-semibold after:absolute after:inset-0 focus-visible:outline-none">
            <span className="line-clamp-2">{deck.name}</span>
          </Link>
          <p className="truncate text-sm text-muted-foreground">{subjectName ?? "No subject"}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="secondary">{pluralize(total, "card")}</Badge>
        {due > 0 && <Badge className="bg-primary/15 text-primary hover:bg-primary/15">{due} due</Badge>}
        {fresh > 0 && <Badge variant="outline">{fresh} new</Badge>}
        {total > 0 && due === 0 && fresh === 0 && <span className="text-muted-foreground">All caught up</span>}
      </div>
      {due + fresh > 0 && (
        <Button asChild size="sm" className="relative z-10 self-start">
          <Link href={`/flashcards/study?deck=${deck.id}`}>
            <Play /> Study
          </Link>
        </Button>
      )}
    </li>
  );
}

const STATE_LABEL: Record<string, string> = { new: "New", learning: "Learning", relearning: "Relearning", review: "Review" };

const DIFFICULTY_STYLE: Record<Difficulty, string> = {
  easy: "border-sky-500/40 text-sky-700 dark:text-sky-300",
  medium: "border-amber-500/40 text-amber-700 dark:text-amber-300",
  hard: "border-destructive/40 text-destructive",
};

type CardFilter = "all" | Difficulty | "new" | "suspended";
const FILTER_LABEL: Record<CardFilter, string> = { all: "All cards", hard: "Hard", medium: "Medium", easy: "Easy", new: "Not studied yet", suspended: "Suspended" };

function matchesFilter(card: Flashcard, filter: CardFilter) {
  if (filter === "all") return true;
  if (filter === "suspended") return card.is_suspended;
  if (filter === "new") return card.state === "new";
  return cardDifficulty(card) === filter;
}

function dueLabel(card: Flashcard, now: number) {
  if (card.is_suspended) return "Suspended";
  if (card.state === "new") return "New";
  const minutes = (Date.parse(card.due_at) - now) / 60_000;
  return minutes <= 0 ? "Due now" : `Due in ${formatInterval(minutes)}`;
}

function CardStats({ card, now }: { card: Flashcard; now: number }) {
  const difficulty = cardDifficulty(card);
  const accuracy = cardAccuracy(card);
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex gap-1">
        {difficulty && (
          <Badge variant="outline" className={cn("text-[11px]", DIFFICULTY_STYLE[difficulty])} title="Based on how you've answered this card">
            {DIFFICULTY_LABEL[difficulty]}
          </Badge>
        )}
        <Badge variant="outline" className="text-[11px]">
          {STATE_LABEL[card.state]}
        </Badge>
      </div>
      <span className="text-[11px] text-muted-foreground">{dueLabel(card, now)}</span>
      {accuracy !== null && (
        <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground tabular" title={`${accuracy}% answered correctly`}>
          <span className="inline-flex items-center gap-0.5">
            <Check className="size-3" aria-hidden />
            <span className="sr-only">Correct:</span> {card.correct_count}
          </span>
          <span className="inline-flex items-center gap-0.5">
            <X className="size-3" aria-hidden />
            <span className="sr-only">Incorrect:</span> {card.incorrect_count}
          </span>
        </span>
      )}
    </div>
  );
}

function DeckDetail({ deckId }: { deckId: string }) {
  const router = useRouter();
  const deck = useDeck(deckId);
  const cards = useCards(deckId);
  const summaries = useDeckSummaries();
  const { data: subjects = [] } = useSubjects();
  const trash = useMoveToTrash();
  const actions = useCardActions();
  const [editingDeck, setEditingDeck] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [deleting, setDeleting] = useState<Flashcard | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CardFilter>("all");
  const [now] = useState(() => Date.now());

  if (deck.isPending) return <Skeleton className="h-64 rounded-2xl" />;
  if (deck.isError || !deck.data) {
    return (
      <Empty className="rounded-2xl border border-dashed py-16">
        <EmptyHeader>
          <EmptyTitle>Deck not found</EmptyTitle>
          <EmptyDescription>It may have been moved to the recycle bin.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/flashcards">All decks</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const d = deck.data;
  const summary = summaries.data?.find((s) => s.deck_id === d.id);
  const studyable = (summary?.due_count ?? 0) + (summary?.new_count ?? 0);
  const subject = d.subject_id ? subjects.find((s) => s.id === d.subject_id) : undefined;
  const q = query.trim().toLowerCase();
  const list = (cards.data ?? []).filter(
    (c) => matchesFilter(c, filter) && (!q || c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q) || c.explanation?.toLowerCase().includes(q)),
  );

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/flashcards" className="hover:text-foreground hover:underline">
            Flashcards
          </Link>
        }
        title={d.name}
        description={
          <>
            {subject ? subject.name : "No subject"} · {pluralize(summary?.total ?? cards.data?.length ?? 0, "card")}
            {summary ? ` · ${summary.due_count} due · ${summary.new_count} new` : ""}
            {d.description && <span className="mt-1 block">{d.description}</span>}
          </>
        }
        actions={
          <>
            {studyable ? (
              <Button asChild>
                <Link href={`/flashcards/study?deck=${d.id}`}>
                  <Play /> Study {studyable}
                </Link>
              </Button>
            ) : (
              <Button disabled>
                <Play /> Nothing due
              </Button>
            )}
            <Button variant="outline" onClick={() => setAdding(true)}>
              <ListPlus /> Add cards
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Deck actions">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditingDeck(true)}>
                  <Pencil /> Edit deck
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => trash.mutate({ type: "flashcard_deck", id: d.id, name: d.name }, { onSuccess: () => router.push("/flashcards") })}
                >
                  <Trash2 /> Move to recycle bin
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {cards.isPending ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : !cards.data?.length ? (
        <Empty className="rounded-2xl border border-dashed py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers />
            </EmptyMedia>
            <EmptyTitle>This deck has no cards</EmptyTitle>
            <EmptyDescription>Add cards one by one or paste a list.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setAdding(true)}>
              <ListPlus /> Add cards
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-48 flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search cards" className="pl-9" aria-label="Search cards" />
            </div>
            <Select value={filter} onValueChange={(v) => setFilter(v as CardFilter)}>
              <SelectTrigger className="w-44" aria-label="Show cards">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FILTER_LABEL) as CardFilter[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {FILTER_LABEL[key]}
                    {key !== "all" && ` (${(cards.data ?? []).filter((c) => matchesFilter(c, key)).length})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ul className="divide-y rounded-2xl border bg-card shadow-soft">
            {list.map((card) => (
              <li key={card.id} className={cn("flex items-start gap-3 p-4", card.is_suspended && "opacity-60")}>
                <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:gap-4">
                  <p className="text-sm font-medium break-words whitespace-pre-wrap">{card.front}</p>
                  <p className="text-sm break-words whitespace-pre-wrap text-muted-foreground">{card.back}</p>
                  {(card.front_image_path || card.back_image_path || card.explanation) && (
                    <p className="flex flex-wrap gap-3 text-[11px] text-muted-foreground sm:col-span-2">
                      {(card.front_image_path || card.back_image_path) && (
                        <span className="inline-flex items-center gap-1">
                          <ImageIcon className="size-3.5" aria-hidden />
                          {card.front_image_path && card.back_image_path ? "Images on both sides" : card.front_image_path ? "Image on the front" : "Image on the back"}
                        </span>
                      )}
                      {card.explanation && (
                        <span className="inline-flex items-center gap-1">
                          <Lightbulb className="size-3.5" aria-hidden /> Explanation
                        </span>
                      )}
                    </p>
                  )}
                </div>
                <CardStats card={card} now={now} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Card actions">
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(card)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        actions.update.mutate(
                          { id: card.id, patch: { is_suspended: !card.is_suspended } },
                          { onSuccess: () => toast.success(card.is_suspended ? "Card will be studied again" : "Card suspended: it won't come up in study") },
                        )
                      }
                    >
                      {card.is_suspended ? <Play /> : <Pause />} {card.is_suspended ? "Unsuspend" : "Suspend"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => actions.reset.mutate(card, { onSuccess: () => toast.success("Card reset to new") })} disabled={card.state === "new"}>
                      <RotateCcw /> Reset progress
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(card)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
          {!list.length && <p className="text-sm text-muted-foreground">{query.trim() ? `No cards match “${query}”.` : `No cards in “${FILTER_LABEL[filter]}”.`}</p>}
        </div>
      )}

      <DeckDialog open={editingDeck} onOpenChange={setEditingDeck} deck={d} />
      <AddCardsDialog open={adding} onOpenChange={setAdding} deckId={d.id} />
      <EditCardDialog card={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this card?"
        description="The card and its review history are deleted permanently. This can't be undone."
        confirmLabel="Delete card"
        destructive
        onConfirm={() => (deleting ? actions.remove.mutateAsync(deleting).then(() => toast.success("Card deleted")) : undefined)}
      />
    </div>
  );
}

/** Uploads a draft's new images; shows the error and returns null if that fails. */
async function uploadImages(userId: string, deckId: string, draft: CardDraft, setBusy: (busy: boolean) => void): Promise<{ card: CardInput; uploaded: string[] } | null> {
  setBusy(true);
  try {
    return await draftToCard(userId, deckId, draft);
  } catch (error) {
    toast.error(errorMessage(error));
    return null;
  } finally {
    setBusy(false);
  }
}

function AddCardsDialog({ open, onOpenChange, deckId }: { open: boolean; onOpenChange: (open: boolean) => void; deckId: string }) {
  const userId = useUserId();
  const add = useAddCards();
  const [mode, setMode] = useState<"one" | "paste">("one");
  const [draft, setDraft] = useState<CardDraft>(emptyDraft);
  const [uploading, setUploading] = useState(false);
  const [paste, setPaste] = useState("");
  const parsed = parseCardText(paste);
  const busy = add.isPending || uploading;

  async function saveOne(keepOpen: boolean) {
    if (!draft.front.trim() || !draft.back.trim()) {
      toast.error("Fill in both sides of the card");
      return;
    }
    const result = await uploadImages(userId, deckId, draft, setUploading);
    if (!result) return;
    try {
      await add.mutateAsync({ deckId, cards: [result.card] });
    } catch {
      // The mutation already showed the error; the new images aren't needed.
      await removeNoteAssets(result.uploaded).catch(() => undefined);
      return;
    }
    toast.success("Card added");
    setDraft(emptyDraft());
    if (!keepOpen) onOpenChange(false);
  }

  async function savePasted() {
    if (!parsed.cards.length) return;
    await add.mutateAsync({ deckId, cards: parsed.cards });
    toast.success(`Added ${pluralize(parsed.cards.length, "card")}`, { description: parsed.skipped ? `${parsed.skipped} line(s) without a separator were skipped.` : undefined });
    setPaste("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add cards</DialogTitle>
          <DialogDescription>Write a card, or paste many at once.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Button size="sm" variant={mode === "one" ? "secondary" : "ghost"} onClick={() => setMode("one")}>
            One card
          </Button>
          <Button size="sm" variant={mode === "paste" ? "secondary" : "ghost"} onClick={() => setMode("paste")}>
            Paste a list
          </Button>
        </div>
        {mode === "one" ? (
          <CardFields draft={draft} onChange={setDraft} idPrefix="card" autoFocus />
        ) : (
          <Field>
            <FieldLabel htmlFor="card-paste">Cards</FieldLabel>
            <Textarea id="card-paste" rows={8} className="font-mono text-xs" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Front | Back\nFront :: Back"} />
            <FieldDescription>
              One card per line: front and back separated by a tab, “::” or “|”. {paste.trim() && `${pluralize(parsed.cards.length, "card")} found${parsed.skipped ? `, ${parsed.skipped} line(s) skipped` : ""}.`}
            </FieldDescription>
          </Field>
        )}
        <DialogFooter>
          {mode === "one" ? (
            <>
              <Button variant="outline" onClick={() => void saveOne(true)} disabled={busy}>
                Add and next
              </Button>
              <Button onClick={() => void saveOne(false)} disabled={busy}>
                {busy && <Spinner />} Add card
              </Button>
            </>
          ) : (
            <Button onClick={() => void savePasted()} disabled={add.isPending || !parsed.cards.length}>
              {add.isPending && <Spinner />} Add {pluralize(parsed.cards.length, "card")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditCardDialog({ card, onClose }: { card: Flashcard | null; onClose: () => void }) {
  return (
    <Dialog open={!!card} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">{card && <EditCardForm key={card.id} card={card} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditCardForm({ card, onClose }: { card: Flashcard; onClose: () => void }) {
  const userId = useUserId();
  const { update } = useCardActions();
  const [draft, setDraft] = useState<CardDraft>(() => draftFromCard(card));
  const [uploading, setUploading] = useState(false);
  const busy = update.isPending || uploading;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!draft.front.trim() || !draft.back.trim()) return toast.error("Fill in both sides of the card");
        const result = await uploadImages(userId, card.deck_id, draft, setUploading);
        if (!result) return;
        try {
          await update.mutateAsync({ id: card.id, patch: result.card });
        } catch {
          await removeNoteAssets(result.uploaded).catch(() => undefined);
          return;
        }
        toast.success("Card saved");
        onClose();
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit card</DialogTitle>
        <DialogDescription>Editing keeps the card&apos;s study progress.</DialogDescription>
      </DialogHeader>
      <div className="my-6">
        <CardFields draft={draft} onChange={setDraft} idPrefix="edit" />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Spinner />} Save
        </Button>
      </DialogFooter>
    </form>
  );
}
