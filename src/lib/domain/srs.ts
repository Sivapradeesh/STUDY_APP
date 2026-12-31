/**
 * Spaced repetition (SM-2 family, close to Anki's defaults). The database
 * function `review_flashcard` applies the same rules with the server clock;
 * this copy only previews the next interval on the rating buttons. Keep both
 * in step (tests in srs.test.ts and the SQL test in PROJECT_PROGRESS.md).
 */
export type CardState = "new" | "learning" | "review" | "relearning";
export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy

export type SrsCard = { state: CardState; ease_factor: number; interval_days: number; repetitions: number; lapses: number };
export type SrsResult = SrsCard & { dueInMinutes: number };

const MIN_EASE = 1.3;
const MAX_EASE = 5;
const MAX_INTERVAL = 36500;
const clampEase = (e: number) => Math.min(MAX_EASE, Math.max(MIN_EASE, Math.round(e * 100) / 100));
const clampInterval = (d: number) => Math.min(MAX_INTERVAL, Math.round(d * 100) / 100);
const DAY = 1440;

export const RATING_LABELS: Record<Rating, string> = { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" };

export function schedule(card: SrsCard, rating: Rating): SrsResult {
  const { ease_factor: ease, interval_days: interval, repetitions, lapses } = card;

  if (card.state !== "review") {
    const relearning = card.state === "relearning";
    if (rating === 1) return { ...card, state: relearning ? "relearning" : "learning", dueInMinutes: 1 };
    if (rating === 2) return { ...card, state: relearning ? "relearning" : "learning", dueInMinutes: 6 };
    if (rating === 3) {
      const days = relearning ? Math.max(1, interval) : 1;
      return { ...card, state: "review", interval_days: clampInterval(days), repetitions: repetitions + 1, dueInMinutes: days * DAY };
    }
    const days = relearning ? Math.max(2, interval * 1.5) : 4;
    return { ...card, state: "review", ease_factor: clampEase(ease + 0.15), interval_days: clampInterval(days), repetitions: repetitions + 1, dueInMinutes: days * DAY };
  }

  if (rating === 1) {
    return { state: "relearning", ease_factor: clampEase(ease - 0.2), interval_days: clampInterval(Math.max(1, interval * 0.5)), repetitions, lapses: lapses + 1, dueInMinutes: 10 };
  }
  const next =
    rating === 2 ? Math.max(interval + 1, interval * 1.2) : rating === 3 ? Math.max(interval + 1, interval * ease) : Math.max(interval + 1, interval * ease * 1.3);
  const nextEase = rating === 2 ? ease - 0.15 : rating === 4 ? ease + 0.15 : ease;
  const days = clampInterval(next);
  return { state: "review", ease_factor: clampEase(nextEase), interval_days: days, repetitions: repetitions + 1, lapses, dueInMinutes: days * DAY };
}

/** "1 min", "10 min", "1 day", "3 mo". Used on rating buttons. */
export function formatInterval(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  if (minutes < DAY) return `${Math.round(minutes / 60)} h`;
  const days = minutes / DAY;
  if (days < 30) return `${Math.round(days)} day${Math.round(days) === 1 ? "" : "s"}`;
  if (days < 365) return `${Math.round(days / 30)} mo`;
  return `${Math.round((days / 365) * 10) / 10} yr`;
}
