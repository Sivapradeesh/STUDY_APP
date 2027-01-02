import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Database, Json, Tables, TablesInsert, TablesUpdate } from "@/types/database";

export type Deck = Tables<"flashcard_decks">;
export type Flashcard = Tables<"flashcards">;
export type DeckSummary = Database["public"]["Functions"]["flashcard_deck_summaries"]["Returns"][number];
export type PracticeTestRow = Tables<"practice_tests">;
export type PracticeAttempt = Tables<"practice_attempts">;

/** Limits that match the database checks, so the UI can stop bad input early. */
export const LIMITS = { deckName: 120, deckDescription: 1000, front: 5000, back: 10000, explanation: 10000, testTitle: 200, questions: 200 } as const;

/** A card as written by the user (images are storage paths in the private note-assets bucket). */
export type CardInput = { front: string; back: string; explanation?: string | null; front_image_path?: string | null; back_image_path?: string | null };
/** Fields of a card the user can edit. */
export type CardPatch = Pick<TablesUpdate<"flashcards">, "front" | "back" | "explanation" | "front_image_path" | "back_image_path" | "is_suspended">;
/** New cards introduced per study session, so a big AI deck doesn't arrive all at once. */
export const NEW_CARDS_PER_SESSION = 20;

// ── Decks ────────────────────────────────────────────────────────────────────
export async function listDecks(supabase: PulseraClient, userId: string): Promise<Deck[]> {
  return unwrap(
    await supabase.from("flashcard_decks").select("*").eq("user_id", userId).is("deleted_at", null).order("updated_at", { ascending: false }),
  );
}

export async function getDeck(supabase: PulseraClient, id: string): Promise<Deck | null> {
  return unwrapMaybe(await supabase.from("flashcard_decks").select("*").eq("id", id).is("deleted_at", null).maybeSingle());
}

export async function deckSummaries(supabase: PulseraClient): Promise<DeckSummary[]> {
  return unwrap(await supabase.rpc("flashcard_deck_summaries"));
}

export async function createDeck(supabase: PulseraClient, values: TablesInsert<"flashcard_decks">): Promise<Deck> {
  return unwrap(await supabase.from("flashcard_decks").insert(values).select("*").single());
}

export async function updateDeck(supabase: PulseraClient, id: string, patch: TablesUpdate<"flashcard_decks">): Promise<Deck> {
  return unwrap(await supabase.from("flashcard_decks").update(patch).eq("id", id).select("*").single());
}

export async function findDeckFromMessage(supabase: PulseraClient, messageId: string): Promise<Deck | null> {
  return unwrapMaybe(
    await supabase.from("flashcard_decks").select("*").eq("source_message_id", messageId).is("deleted_at", null).maybeSingle(),
  );
}

/**
 * Creates a deck with its cards. If the cards fail to save, the empty deck is
 * removed again so nothing half-made is left behind.
 */
export async function createDeckWithCards(
  supabase: PulseraClient,
  deck: TablesInsert<"flashcard_decks">,
  cards: CardInput[],
  source: "ai" | "manual" | "import",
): Promise<Deck> {
  const created = await createDeck(supabase, deck);
  try {
    if (cards.length) await addCards(supabase, created.id, cards, source);
    return created;
  } catch (error) {
    await supabase.from("flashcard_decks").delete().eq("id", created.id);
    throw error;
  }
}

// ── Cards ────────────────────────────────────────────────────────────────────
export async function listCards(supabase: PulseraClient, deckId: string): Promise<Flashcard[]> {
  return unwrap(await supabase.from("flashcards").select("*").eq("deck_id", deckId).order("created_at").order("id"));
}

export async function addCards(supabase: PulseraClient, deckId: string, cards: CardInput[], source: "ai" | "manual" | "import" = "manual") {
  const rows = cards
    .map((c) => ({
      front: c.front.trim().slice(0, LIMITS.front),
      back: c.back.trim().slice(0, LIMITS.back),
      explanation: c.explanation?.trim().slice(0, LIMITS.explanation) || null,
      front_image_path: c.front_image_path ?? null,
      back_image_path: c.back_image_path ?? null,
    }))
    .filter((c) => c.front && c.back)
    .map((c) => ({ ...c, deck_id: deckId, source }));
  if (!rows.length) return [];
  return unwrap(await supabase.from("flashcards").insert(rows).select("*"));
}

export async function updateCard(supabase: PulseraClient, id: string, patch: CardPatch): Promise<Flashcard> {
  return unwrap(await supabase.from("flashcards").update(patch).eq("id", id).select("*").single());
}

/** Back to "new", as if never studied. Review history is kept. */
export async function resetCard(supabase: PulseraClient, id: string): Promise<Flashcard> {
  return unwrap(
    await supabase
      .from("flashcards")
      .update({ state: "new", ease_factor: 2.5, interval_days: 0, repetitions: 0, lapses: 0, due_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single(),
  );
}

export async function deleteCard(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("flashcards").delete().eq("id", id).select("id"));
}

/**
 * Cards to study now: everything already in learning or review that is due,
 * then up to `newLimit` new cards in the order they were added. `deckId` null
 * means every deck.
 */
export async function studyQueue(supabase: PulseraClient, deckId: string | null, newLimit = NEW_CARDS_PER_SESSION): Promise<Flashcard[]> {
  const nowIso = new Date().toISOString();
  let due = supabase.from("flashcards").select("*, flashcard_decks!inner(deleted_at)").neq("state", "new").eq("is_suspended", false).lte("due_at", nowIso).is("flashcard_decks.deleted_at", null);
  let fresh = supabase.from("flashcards").select("*, flashcard_decks!inner(deleted_at)").eq("state", "new").eq("is_suspended", false).is("flashcard_decks.deleted_at", null);
  if (deckId) {
    due = due.eq("deck_id", deckId);
    fresh = fresh.eq("deck_id", deckId);
  }
  const [dueRows, newRows] = await Promise.all([due.order("due_at").limit(500), fresh.order("created_at").order("id").limit(newLimit)]);
  const strip = (rows: (Flashcard & { flashcard_decks?: unknown })[]) =>
    rows.map((row) => {
      const card = { ...row };
      delete card.flashcard_decks;
      return card as Flashcard;
    });
  return [...strip(unwrap(dueRows)), ...strip(unwrap(newRows))];
}

export async function reviewCard(supabase: PulseraClient, cardId: string, rating: 1 | 2 | 3 | 4, durationMs?: number): Promise<Flashcard> {
  return unwrap(
    await supabase.rpc("review_flashcard", { p_card_id: cardId, p_rating: rating, p_duration_ms: durationMs == null ? null : Math.round(durationMs) }),
  ) as Flashcard;
}

// ── Practice tests ───────────────────────────────────────────────────────────
/** Stored question shape (`practice_tests.questions`). */
export type TestQuestion = {
  id: string;
  kind: "mcq" | "short" | "long";
  question: string;
  options: string[];
  answerIndex: number;
  marks: number;
  modelAnswer: string;
};

export function parseQuestions(json: Json): TestQuestion[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((raw, i) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const q = raw as Record<string, unknown>;
    const kind = q.kind === "mcq" || q.kind === "long" ? q.kind : "short";
    const options = Array.isArray(q.options) ? q.options.filter((o): o is string => typeof o === "string") : [];
    const answerIndex = typeof q.answerIndex === "number" ? q.answerIndex : -1;
    const question = typeof q.question === "string" ? q.question : "";
    if (!question.trim()) return [];
    const isMcq = kind === "mcq" && options.length >= 2 && answerIndex >= 0 && answerIndex < options.length;
    return [
      {
        id: typeof q.id === "string" ? q.id : String(i),
        kind: isMcq ? "mcq" : kind === "mcq" ? "short" : kind,
        question,
        options: isMcq ? options : [],
        answerIndex: isMcq ? answerIndex : -1,
        marks: typeof q.marks === "number" && q.marks >= 1 ? Math.min(100, Math.round(q.marks)) : 1,
        modelAnswer: typeof q.modelAnswer === "string" ? q.modelAnswer : "",
      },
    ];
  });
}

export async function listTests(supabase: PulseraClient, userId: string): Promise<PracticeTestRow[]> {
  return unwrap(await supabase.from("practice_tests").select("*").eq("user_id", userId).order("created_at", { ascending: false }));
}

export async function getTest(supabase: PulseraClient, id: string): Promise<PracticeTestRow | null> {
  return unwrapMaybe(await supabase.from("practice_tests").select("*").eq("id", id).maybeSingle());
}

export async function findTestFromMessage(supabase: PulseraClient, messageId: string): Promise<PracticeTestRow | null> {
  return unwrapMaybe(await supabase.from("practice_tests").select("*").eq("source_message_id", messageId).maybeSingle());
}

export async function createTest(supabase: PulseraClient, values: TablesInsert<"practice_tests">): Promise<PracticeTestRow> {
  return unwrap(await supabase.from("practice_tests").insert(values).select("*").single());
}

export async function updateTest(supabase: PulseraClient, id: string, patch: TablesUpdate<"practice_tests">): Promise<PracticeTestRow> {
  return unwrap(await supabase.from("practice_tests").update(patch).eq("id", id).select("*").single());
}

/** Deletes the test and its attempts (foreign key cascade). */
export async function deleteTest(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("practice_tests").delete().eq("id", id).select("id"));
}

export async function listAttempts(supabase: PulseraClient, userId: string, testId?: string): Promise<PracticeAttempt[]> {
  let q = supabase.from("practice_attempts").select("*").eq("user_id", userId).not("completed_at", "is", null);
  if (testId) q = q.eq("test_id", testId);
  return unwrap(await q.order("completed_at", { ascending: false }).limit(200));
}

export type AttemptAnswers = Record<string, { choice?: number; text?: string; awarded?: number }>;

export async function saveAttempt(
  supabase: PulseraClient,
  values: { test_id: string; answers: AttemptAnswers; score: number; max_score: number; started_at: string; duration_seconds: number },
): Promise<PracticeAttempt> {
  return unwrap(
    await supabase
      .from("practice_attempts")
      .insert({ ...values, answers: values.answers as unknown as NonNullable<Json>, completed_at: new Date().toISOString() })
      .select("*")
      .single(),
  );
}

export async function deleteAttempt(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("practice_attempts").delete().eq("id", id).select("id"));
}
