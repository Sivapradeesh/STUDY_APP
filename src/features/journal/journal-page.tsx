"use client";

import { CalendarDays, ChevronLeft, ChevronRight, NotebookText, Timer, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DictationButton } from "@/components/common/dictation-button";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useTimeZone } from "@/hooks/use-profile";
import { appendDictation, useSpeechSupported } from "@/hooks/use-dictation";
import { addDaysToKey, formatDayKey, lastNDays, relativeDayLabel, startOfDayInZone, todayKey } from "@/lib/utilities/dates";
import { formatDuration, pluralize, truncate } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { JOURNAL_LIMITS, type JournalEntry, type JournalValues } from "@/services/journal";
import { useDayFocus, useDeleteJournal, useJournal, useSaveJournal } from "./hooks";

const MOODS = [
  { emoji: "😞", label: "Very low" },
  { emoji: "🙁", label: "Low" },
  { emoji: "😐", label: "Okay" },
  { emoji: "🙂", label: "Good" },
  { emoji: "😄", label: "Great" },
];
const SCALE = ["Very low", "Low", "Medium", "High", "Very high"];
const MOOD_TONE = ["bg-rose-500/70", "bg-orange-400/70", "bg-amber-300/80", "bg-emerald-400/70", "bg-emerald-600/80"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function JournalRoute() {
  const params = useSearchParams();
  const router = useRouter();
  const zone = useTimeZone();
  const journal = useJournal();
  const today = todayKey(zone);

  const entryId = params.get("entry");
  const dateParam = params.get("date");
  const fromEntry = entryId ? journal.data?.find((e) => e.id === entryId)?.entry_date : undefined;
  const requested = dateParam && DATE_RE.test(dateParam) ? dateParam : fromEntry;
  const date = requested && requested <= today ? requested : today;
  const entry = journal.data?.find((e) => e.entry_date === date);
  const speech = useSpeechSupported();

  const go = useCallback((key: string) => router.replace(key === today ? "/journal" : `/journal?date=${key}`, { scroll: false }), [router, today]);

  return (
    <div>
      <PageHeader
        title="Journal"
        description="A few lines a day about how studying went: what helped, what got in the way, what's next."
        actions={
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => go(addDaysToKey(date, -1))}>
              <ChevronLeft />
            </Button>
            <Input
              type="date"
              value={date}
              max={today}
              onChange={(e) => DATE_RE.test(e.target.value) && go(e.target.value)}
              className="w-40"
              aria-label="Journal date"
            />
            <Button variant="outline" size="icon" aria-label="Next day" disabled={date >= today} onClick={() => go(addDaysToKey(date, 1))}>
              <ChevronRight />
            </Button>
            {date !== today && (
              <Button variant="outline" onClick={() => go(today)}>
                Today
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <aside className="order-2 space-y-4">
          <MoodStrip entries={journal.data ?? []} zone={zone} />
          <section className="rounded-2xl border bg-card shadow-soft">
            <h2 className="border-b px-4 py-3 text-sm font-semibold">Entries</h2>
            {journal.isPending ? (
              <div className="space-y-2 p-4">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : !journal.data?.length ? (
              <p className="p-4 text-sm text-muted-foreground">Your entries will be listed here.</p>
            ) : (
              <ul className="max-h-[60vh] divide-y overflow-y-auto">
                {journal.data.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => go(e.entry_date)}
                      className={cn("flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent", e.entry_date === date && "bg-accent")}
                      aria-current={e.entry_date === date ? "date" : undefined}
                    >
                      <span className="text-lg leading-none" aria-hidden>
                        {e.mood ? MOODS[e.mood - 1].emoji : "·"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{relativeDayLabel(e.entry_date, today)}</span>
                        <span className="block truncate text-xs text-muted-foreground">{truncate(e.content || e.highlights || e.tomorrow_plan || "No text", 70)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {speech && <p className="px-1 text-xs text-muted-foreground">Tip: use the microphone buttons to type by voice.</p>}
        </aside>

        <div className="order-1">
          {journal.isPending ? (
            <Skeleton className="h-[480px] rounded-2xl" />
          ) : journal.isError ? (
            <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
              Your journal couldn&apos;t be loaded.
              <Button variant="outline" size="sm" onClick={() => journal.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <EntryEditor key={date} date={date} entry={entry} zone={zone} today={today} />
          )}
        </div>
      </div>
    </div>
  );
}

function MoodStrip({ entries, zone }: { entries: JournalEntry[]; zone: string }) {
  const days = lastNDays(14, zone);
  const byDate = new Map(entries.map((e) => [e.entry_date, e]));
  const rated = days.filter((d) => byDate.get(d)?.mood).length;
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-soft">
      <h2 className="mb-1 text-sm font-semibold">Mood, last 14 days</h2>
      <p className="mb-3 text-xs text-muted-foreground">{rated ? `${pluralize(rated, "day")} rated` : "Rate your mood to see it here."}</p>
      <ol className="grid grid-cols-14 gap-1" aria-label="Mood by day">
        {days.map((d) => {
          const mood = byDate.get(d)?.mood;
          return (
            <li
              key={d}
              title={`${formatDayKey(d, { weekday: "short", day: "numeric", month: "short" })}: ${mood ? MOODS[mood - 1].label : "no rating"}`}
              className={cn("aspect-square rounded-sm", mood ? MOOD_TONE[mood - 1] : "bg-muted")}
            >
              <span className="sr-only">
                {formatDayKey(d)}: {mood ? MOODS[mood - 1].label : "no rating"}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

type Form = { mood: number | null; energy: number | null; focus_rating: number | null; content: string; highlights: string; distractions: string; tomorrow_plan: string };

function toForm(entry?: JournalEntry): Form {
  return {
    mood: entry?.mood ?? null,
    energy: entry?.energy ?? null,
    focus_rating: entry?.focus_rating ?? null,
    content: entry?.content ?? "",
    highlights: entry?.highlights ?? "",
    distractions: entry?.distractions ?? "",
    tomorrow_plan: entry?.tomorrow_plan ?? "",
  };
}

function toValues(form: Form): JournalValues {
  return {
    mood: form.mood,
    energy: form.energy,
    focus_rating: form.focus_rating,
    content: form.content.slice(0, JOURNAL_LIMITS.content),
    highlights: form.highlights.trim() ? form.highlights.slice(0, JOURNAL_LIMITS.other) : null,
    distractions: form.distractions.trim() ? form.distractions.slice(0, JOURNAL_LIMITS.other) : null,
    tomorrow_plan: form.tomorrow_plan.trim() ? form.tomorrow_plan.slice(0, JOURNAL_LIMITS.other) : null,
  };
}

function EntryEditor({ date, entry, zone, today }: { date: string; entry?: JournalEntry; zone: string; today: string }) {
  const save = useSaveJournal();
  const remove = useDeleteJournal();
  const [form, setForm] = useState<Form>(() => toForm(entry));
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(entry?.updated_at ?? null);
  const [confirming, setConfirming] = useState(false);
  const edits = useRef(0);

  const latest = useRef({ form, dirty, mutate: save.mutate });
  useEffect(() => {
    latest.current = { form, dirty, mutate: save.mutate };
  });

  const range = useMemo(() => ({ from: startOfDayInZone(date, zone), to: startOfDayInZone(addDaysToKey(date, 1), zone) }), [date, zone]);
  const focus = useDayFocus(range.from, range.to);

  const change = (patch: Partial<Form>) => {
    edits.current += 1;
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  const flush = useCallback(async () => {
    const version = edits.current;
    try {
      const saved = await save.mutateAsync({ date, values: toValues(latest.current.form) });
      setSavedAt(saved.updated_at);
      if (edits.current === version) setDirty(false);
    } catch {
      // The toast comes from the mutation; the entry stays marked unsaved.
    }
  }, [date, save]);

  // Saves a moment after typing stops.
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => void flush(), 1200);
    return () => window.clearTimeout(timer);
  }, [form, dirty, flush]);

  // Unsaved words are saved when switching days, and the browser warns before closing.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current.dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      const l = latest.current;
      if (l.dirty) l.mutate({ date, values: toValues(l.form) });
    };
  }, [date]);

  const status = save.isPending ? "Saving…" : dirty ? "Unsaved changes" : savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Not written yet";

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarDays className="size-5 text-muted-foreground" aria-hidden />
            {formatDayKey(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            {date === today && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Today</span>}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Timer className="size-4" aria-hidden />
            {focus.isPending
              ? "Checking focus time…"
              : focus.data && focus.data.sessions > 0
                ? `${formatDuration(focus.data.seconds)} focused in ${pluralize(focus.data.sessions, "session")} this day`
                : "No focus sessions recorded this day"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("text-xs", dirty ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")} aria-live="polite">
            {status}
          </span>
          {entry && (
            <Button variant="ghost" size="icon" className="size-8" aria-label="Delete this entry" onClick={() => setConfirming(true)}>
              <Trash2 />
            </Button>
          )}
        </div>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Rating label="Mood" value={form.mood} onChange={(v) => change({ mood: v })} options={MOODS.map((m) => ({ text: m.emoji, label: m.label }))} />
        <Rating label="Energy" value={form.energy} onChange={(v) => change({ energy: v })} options={SCALE.map((label, i) => ({ text: String(i + 1), label }))} />
        <Rating label="Focus" value={form.focus_rating} onChange={(v) => change({ focus_rating: v })} options={SCALE.map((label, i) => ({ text: String(i + 1), label }))} />
      </div>

      <div className="grid gap-5">
        <Field id="journal-content" label="How did studying go?" value={form.content} max={JOURNAL_LIMITS.content} rows={6} placeholder="What you studied, what clicked, what didn't…" onChange={(v) => change({ content: v })} />
        <div className="grid gap-5 md:grid-cols-2">
          <Field id="journal-highlights" label="What went well" value={form.highlights} max={JOURNAL_LIMITS.other} rows={3} onChange={(v) => change({ highlights: v })} />
          <Field id="journal-distractions" label="What got in the way" value={form.distractions} max={JOURNAL_LIMITS.other} rows={3} onChange={(v) => change({ distractions: v })} />
        </div>
        <Field id="journal-plan" label="Plan for tomorrow" value={form.tomorrow_plan} max={JOURNAL_LIMITS.other} rows={3} onChange={(v) => change({ tomorrow_plan: v })} />
      </div>

      {!entry && !dirty && (
        <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
          <NotebookText className="size-4" aria-hidden /> Start typing or pick a rating: the entry saves automatically.
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this journal entry?"
        description="The entry for this day is deleted permanently. This can't be undone."
        confirmLabel="Delete entry"
        destructive
        onConfirm={() =>
          entry
            ? remove.mutateAsync(entry.id).then(() => {
                latest.current.dirty = false;
                setDirty(false);
                setForm(toForm(undefined));
                setSavedAt(null);
                toast.success("Entry deleted");
              })
            : undefined
        }
      />
    </section>
  );
}

function Rating({ label, value, onChange, options }: { label: string; value: number | null; onChange: (value: number | null) => void; options: { text: string; label: string }[] }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{value ? options[value - 1].label : "Not rated"}</span>
      </div>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {options.map((o, i) => {
          const selected = value === i + 1;
          return (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${label}: ${o.label}`}
              title={o.label}
              onClick={() => onChange(selected ? null : i + 1)}
              className={cn(
                "flex h-9 flex-1 items-center justify-center rounded-lg border text-sm transition-colors hover:bg-accent",
                selected && "border-primary bg-primary/15 font-semibold text-primary",
              )}
            >
              {o.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Field({ id, label, value, onChange, max, rows, placeholder }: { id: string; label: string; value: string; onChange: (value: string) => void; max: number; rows: number; placeholder?: string }) {
  return (
    <div className="grid gap-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <DictationButton onText={(text) => onChange(appendDictation(value, text).slice(0, max))} label={`Voice typing for “${label}”`} className="justify-end" />
      </div>
      <Textarea id={id} rows={rows} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
