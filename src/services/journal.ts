import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap, unwrapMaybe } from "@/lib/supabase/errors";
import type { Tables, TablesInsert } from "@/types/database";

export type JournalEntry = Tables<"study_journal">;
export type JournalValues = Pick<TablesInsert<"study_journal">, "mood" | "energy" | "focus_rating" | "content" | "highlights" | "distractions" | "tomorrow_plan">;

export const JOURNAL_LIMITS = { content: 20000, other: 5000 } as const;

export async function listJournal(supabase: PulseraClient, userId: string, limit = 400): Promise<JournalEntry[]> {
  return unwrap(await supabase.from("study_journal").select("*").eq("user_id", userId).order("entry_date", { ascending: false }).limit(limit));
}

export async function getJournalEntry(supabase: PulseraClient, id: string): Promise<JournalEntry | null> {
  return unwrapMaybe(await supabase.from("study_journal").select("*").eq("id", id).maybeSingle());
}

/** One entry per day: saving a date that already has an entry updates it. */
export async function saveJournal(supabase: PulseraClient, userId: string, date: string, values: JournalValues): Promise<JournalEntry> {
  return unwrap(
    await supabase
      .from("study_journal")
      .upsert({ user_id: userId, entry_date: date, ...values }, { onConflict: "user_id,entry_date" })
      .select("*")
      .single(),
  );
}

export async function deleteJournal(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("study_journal").delete().eq("id", id).select("id"));
}

/** Focus time recorded in a time window (a calendar day in the user's zone). */
export async function focusBetween(supabase: PulseraClient, userId: string, from: Date, to: Date): Promise<{ seconds: number; sessions: number }> {
  const rows = unwrap(
    await supabase
      .from("study_sessions")
      .select("duration_seconds")
      .eq("user_id", userId)
      .eq("kind", "focus")
      .in("status", ["completed", "stopped"])
      .gte("started_at", from.toISOString())
      .lt("started_at", to.toISOString()),
  );
  return { seconds: rows.reduce((sum, r) => sum + (r.duration_seconds ?? 0), 0), sessions: rows.length };
}
