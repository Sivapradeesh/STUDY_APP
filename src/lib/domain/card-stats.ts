/** Difficulty and order helpers for flashcards (pure, so they can be tested). */

export type Difficulty = "easy" | "medium" | "hard";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

type CardHistory = { state: string; ease_factor: number; lapses: number; correct_count: number; incorrect_count: number };

/**
 * How hard a card has been for this person, from their own review history:
 * forgotten cards and cards rated "Hard" lower the ease factor; "Again" counts
 * as incorrect. Cards answered fewer than two times have no difficulty yet.
 */
export function cardDifficulty(card: CardHistory): Difficulty | null {
  const reviews = card.correct_count + card.incorrect_count;
  // One answer says little about a card, so a label needs at least two.
  if (card.state === "new" || reviews < 2) return null;
  const accuracy = card.correct_count / reviews;
  if (card.lapses >= 2 || card.ease_factor < 2.1 || (reviews >= 3 && accuracy < 0.7)) return "hard";
  if (card.lapses === 0 && card.ease_factor >= 2.5 && accuracy >= 0.9) return "easy";
  return "medium";
}

/** Share of reviews answered correctly, as a whole percentage, or null before the first review. */
export function cardAccuracy(card: Pick<CardHistory, "correct_count" | "incorrect_count">): number | null {
  const reviews = card.correct_count + card.incorrect_count;
  return reviews ? Math.round((card.correct_count / reviews) * 100) : null;
}

/** A shuffled copy (Fisher–Yates). `random` is injectable for tests. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
