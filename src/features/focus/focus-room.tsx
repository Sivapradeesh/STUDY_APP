"use client";

import { Coffee, Expand, Flame, Minimize, Pause, Play, Settings2, SkipForward, Square, Trash2, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { features } from "@/config/features";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useStudyStats } from "@/features/dashboard/use-study-stats";
import { WeeklyChart } from "@/features/dashboard/weekly-chart";
import { FocusTaskPicker } from "@/features/planner/focus-task-picker";
import { useDailyGoalMinutes } from "@/features/profile/use-goals";
import { SubjectIconBadge } from "@/features/subjects/subject-icon";
import { useSubjects } from "@/features/subjects/hooks";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useNow } from "@/hooks/use-now";
import { usePreferences, useUpdatePreferences } from "@/hooks/use-profile";
import { elapsedSeconds, isFinished, progress, remainingSeconds } from "@/lib/domain/timer";
import { formatClock, formatDuration, pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import type { Preferences } from "@/services/profile";
import type { StudySession } from "@/services/focus";
import {
  FOCUS_MODES,
  isCycleMode,
  KIND_LABEL,
  nextPhase,
  plannedSeconds,
  type CycleDurations,
  type FocusMode,
  type SessionKind,
} from "./focus-plan";
import { AMBIENT_OPTIONS, FocusSettings } from "./focus-settings";
import { deviceId, useFocusStore } from "./focus-store";
import { SessionHistory } from "./session-history";
import { notify, playCompletion, startAmbient, unlockAudio, vibrate, type AmbientSound, type CompletionSound } from "./sounds";
import { useActiveSession } from "./use-active-session";
import {
  useDeleteSession,
  useFinishSession,
  usePauseSession,
  useRecordInterruption,
  useResumeSession,
  useStartSession,
} from "./use-focus";

/** Interruptions shorter than this (a quick glance at another tab) aren't counted. */
const INTERRUPTION_MIN_SECONDS = 5;
const NO_SUBJECT = "none";

function durationsFor(mode: FocusMode, prefs: Preferences, custom: ReturnType<typeof useFocusStore.getState>["custom"]): CycleDurations {
  if (mode === "custom") return { ...custom, interval: prefs.long_break_interval };
  return {
    focusMinutes: prefs.focus_minutes,
    shortBreakMinutes: prefs.short_break_minutes,
    longBreakMinutes: prefs.long_break_minutes,
    interval: prefs.long_break_interval,
  };
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(el.tagName) || el.getAttribute("role") === "slider");
}

// ── Fullscreen ───────────────────────────────────────────────────────────────
function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}
function useIsFullscreen() {
  return useSyncExternalStore(subscribeFullscreen, () => document.fullscreenElement != null, () => false);
}

// ── Page ─────────────────────────────────────────────────────────────────────
export function FocusRoom() {
  const { data: session, isPending: sessionPending, isError: sessionError, refetch } = useActiveSession();
  const { data: prefs, isPending: prefsPending } = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Focus Room"
        description="Timed focus sessions that keep counting even if you refresh or switch devices."
        actions={
          <Button variant="outline" onClick={() => setSettingsOpen(true)}>
            <Settings2 /> Timer settings
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          {sessionPending || prefsPending ? (
            <Skeleton className="h-[30rem] rounded-3xl" />
          ) : sessionError || !prefs ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              The timer couldn&apos;t be loaded.
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <TimerPanel session={session ?? null} prefs={prefs} />
          )}
          <WeekCard />
        </div>
        <aside className="space-y-6">
          <TodayCard />
          <SessionHistory />
        </aside>
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Timer settings</SheetTitle>
            <SheetDescription>Saved to your account and used on every device.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <FocusSettings />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ── Timer panel: runs the cycle ──────────────────────────────────────────────
function TimerPanel({ session, prefs }: { session: StudySession | null; prefs: Preferences }) {
  const store = useFocusStore();
  const { data: subjects } = useSubjects();
  const activeSubjects = (subjects ?? []).filter((s) => !s.is_archived);
  const subjectId = activeSubjects.some((s) => s.id === store.subjectId) ? store.subjectId : null;

  const start = useStartSession();
  const finish = useFinishSession();

  const startPhase = useCallback(
    (mode: FocusMode, kind: SessionKind, cycle: number) => {
      unlockAudio();
      const durations = durationsFor(mode, prefs, useFocusStore.getState().custom);
      start.mutate(
        {
          mode,
          kind,
          plannedSeconds: plannedSeconds(mode, kind, durations, useFocusStore.getState().countdownMinutes),
          // Breaks aren't study time for a subject.
          subjectId: kind === "focus" ? subjectId : null,
          taskId: kind === "focus" ? useFocusStore.getState().taskId : null,
          cycleNumber: isCycleMode(mode) ? cycle : null,
          deviceId: deviceId(),
        },
        { onSuccess: () => useFocusStore.getState().setUpNext(null) },
      );
    },
    [prefs, start, subjectId],
  );

  /** Ends the session, then plays the alerts and sets up (or starts) the next phase. */
  const end = useCallback(
    (current: StudySession, status: "completed" | "stopped", natural: boolean) => {
      finish.mutate(
        { id: current.id, status },
        {
          onSuccess: (row) => {
            const wasFocus = row.kind === "focus";
            if (natural) {
              if (prefs.sound_enabled) playCompletion(prefs.completion_sound as CompletionSound, prefs.sound_volume);
              if (prefs.haptics_enabled) vibrate([200, 100, 200]);
              if (wasFocus && prefs.notify_session_complete) {
                void notify("Focus session complete", `${formatDuration(row.duration_seconds)} of focus. Time for a break.`);
              } else if (!wasFocus && prefs.notify_break_reminders) {
                void notify("Break's over", "Ready for the next focus session?");
              }
            }
            if (wasFocus) toast.success(`Saved ${formatDuration(row.duration_seconds)} of focus.`);

            const next = nextPhase(row, prefs.long_break_interval);
            if (!next) return;
            const autoStart = natural && (next.kind === "focus" ? prefs.auto_start_focus : prefs.auto_start_breaks);
            if (autoStart) startPhase(row.mode as FocusMode, next.kind, next.cycle);
            else useFocusStore.getState().setUpNext({ ...next, mode: row.mode as FocusMode });
          },
        },
      );
    },
    [finish, prefs, startPhase],
  );

  return session ? (
    <ActiveTimer session={session} prefs={prefs} onEnd={end} ending={finish.isPending} />
  ) : (
    <SetupTimer
      prefs={prefs}
      subjects={activeSubjects}
      subjectId={subjectId}
      starting={start.isPending}
      onStart={startPhase}
    />
  );
}

// ── Ring ─────────────────────────────────────────────────────────────────────
function TimerRing({ ratio, kind, children }: { ratio: number; kind: SessionKind; children: React.ReactNode }) {
  const size = 280;
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[18rem]">
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, ratio)))}
          className={cn("transition-[stroke-dashoffset] duration-1000 ease-linear", kind === "focus" ? "stroke-primary" : "stroke-ember")}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

function CycleDots({ cycle, interval }: { cycle: number; interval: number }) {
  const position = ((cycle - 1) % interval) + 1;
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Session ${position} of ${interval} before a long break`}>
      {Array.from({ length: interval }, (_, i) => (
        <span key={i} className={cn("size-2 rounded-full", i < position ? "bg-primary" : "bg-muted")} />
      ))}
    </div>
  );
}

// ── Active session ───────────────────────────────────────────────────────────
function ActiveTimer({
  session,
  prefs,
  onEnd,
  ending,
}: {
  session: StudySession;
  prefs: Preferences;
  onEnd: (session: StudySession, status: "completed" | "stopped", natural: boolean) => void;
  ending: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const clockOffset = useFocusStore((s) => s.clockOffset);
  const offset = clockOffset?.sessionId === session.id ? clockOffset.ms : 0;
  const tick = useNow("second");
  const now = tick - offset;
  const ready = tick !== 0;

  const pause = usePauseSession();
  const resume = useResumeSession();
  const discard = useDeleteSession();
  const interrupt = useRecordInterruption();
  const updatePrefs = useUpdatePreferences();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const isFullscreen = useIsFullscreen();
  const { data: subjects } = useSubjects();
  const subject = subjects?.find((s) => s.id === session.subject_id);

  const kind = session.kind as SessionKind;
  const running = session.status === "running";
  const timed = session.planned_seconds != null;
  const elapsed = ready ? elapsedSeconds(session, now) : session.accumulated_seconds;
  const remaining = ready ? remainingSeconds(session, now) : session.planned_seconds;
  const clock = formatClock(timed ? Math.ceil(remaining ?? 0) : Math.floor(elapsed));
  const ratio = timed ? progress(session, now) : (elapsed % 60) / 60;
  const busy = pause.isPending || resume.isPending || ending || discard.isPending;

  useDocumentTitle(`${clock} · ${KIND_LABEL[kind]}`);

  // Timed sessions end themselves, including one that ran out while the app was closed.
  const endedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !running || !timed || endedRef.current === session.id) return;
    if (isFinished(session, now)) {
      endedRef.current = session.id;
      onEnd(session, "completed", true);
    }
  }, [ready, running, timed, session, now, onEnd]);

  // Interruptions: leaving the tab during a running focus session.
  useEffect(() => {
    if (!running || kind !== "focus") return;
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (hiddenAt != null) {
        const seconds = (Date.now() - hiddenAt) / 1000;
        hiddenAt = null;
        if (seconds >= INTERRUPTION_MIN_SECONDS) interrupt.mutate({ id: session.id, seconds });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- interrupt.mutate is stable
  }, [running, kind, session.id]);

  // Ask before closing the page during focus (the timer itself keeps going).
  useEffect(() => {
    if (!running || kind !== "focus") return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [running, kind]);

  // Background sound while focusing.
  const ambient = prefs.sound_enabled ? (prefs.ambient_sound as AmbientSound) : "none";
  useEffect(() => {
    if (!running || kind !== "focus" || ambient === "none") return;
    return startAmbient(ambient, prefs.sound_volume);
  }, [running, kind, ambient, prefs.sound_volume]);

  const togglePause = useCallback(() => {
    unlockAudio();
    if (running) pause.mutate(session.id);
    else resume.mutate(session.id);
  }, [running, pause, resume, session.id]);

  // Space pauses or resumes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || isTyping(event.target) || busy) return;
      event.preventDefault();
      togglePause();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePause, busy]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void panelRef.current?.requestFullscreen?.().catch(() => toast.error("Full screen isn't available here."));
  };

  const finishLabel = kind !== "focus" ? "End break" : timed ? "Finish early" : "Finish";

  return (
    <div
      ref={panelRef}
      className={cn(
        "relative flex flex-col gap-6 rounded-3xl border bg-card p-6 shadow-soft sm:p-8",
        isFullscreen && "justify-center rounded-none border-0",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {kind === "focus" ? (
            subject ? (
              <>
                <SubjectIconBadge icon={subject.icon} color={subject.color} size="sm" />
                <span className="truncate text-sm font-medium">{subject.name}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">No subject</span>
            )
          ) : (
            <span className="flex items-center gap-2 text-sm font-medium text-ember">
              <Coffee className="size-4" /> Take a breather
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {kind === "focus" && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={ambient === "none" ? "Turn on background sound" : "Turn off background sound"}
              title={ambient === "none" ? "Background sound off" : `Background sound: ${AMBIENT_OPTIONS.find((o) => o.value === ambient)?.label}`}
              onClick={() => {
                unlockAudio();
                updatePrefs.mutate(
                  ambient === "none"
                    ? { ambient_sound: prefs.ambient_sound === "none" ? "rain" : prefs.ambient_sound, sound_enabled: true }
                    : { ambient_sound: "none" },
                );
              }}
            >
              {ambient === "none" ? <VolumeX /> : <Volume2 />}
            </Button>
          )}
          <Button variant="ghost" size="icon" aria-label={isFullscreen ? "Exit full screen" : "Full screen"} onClick={toggleFullscreen}>
            {isFullscreen ? <Minimize /> : <Expand />}
          </Button>
        </div>
      </div>

      <TimerRing ratio={ratio} kind={kind}>
        <span className="text-sm font-medium text-muted-foreground">
          {KIND_LABEL[kind]}
          {!running && " · paused"}
        </span>
        <span className="tabular mt-1 text-6xl font-semibold tracking-tight sm:text-7xl" role="timer" aria-live="off">
          {clock}
        </span>
        <span className="mt-2 text-xs text-muted-foreground">
          {timed ? `${formatDuration(Math.floor(elapsed))} of ${formatDuration(session.planned_seconds ?? 0)}` : "Stopwatch"}
        </span>
      </TimerRing>

      {isCycleMode(session.mode) && session.cycle_number != null && (
        <CycleDots cycle={session.cycle_number} interval={prefs.long_break_interval} />
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button size="lg" className="min-w-36" onClick={togglePause} disabled={busy}>
          {running ? <Pause /> : <Play />}
          {running ? "Pause" : "Resume"}
        </Button>
        <Button
          size="lg"
          variant="outline"
          disabled={busy}
          onClick={() => onEnd(session, timed || kind !== "focus" ? "stopped" : "completed", false)}
        >
          {kind !== "focus" ? <SkipForward /> : <Square />}
          {finishLabel}
        </Button>
        <Button size="lg" variant="ghost" disabled={busy} onClick={() => setConfirmDiscard(true)}>
          <Trash2 /> Discard
        </Button>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {kind === "focus" && session.interruption_count > 0
          ? `${pluralize(session.interruption_count, "interruption")} so far (time away from this tab). `
          : ""}
        Press <kbd className="rounded border px-1">Space</kbd> to pause or resume.
        {running && " The timer keeps running if you close the page."}
      </p>

      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard this session?"
        description="It will be removed and won't count towards your study time."
        confirmLabel="Discard"
        destructive
        onConfirm={async () => {
          await discard.mutateAsync({ id: session.id, active: true });
          setConfirmDiscard(false);
          toast.success("Session discarded.");
        }}
      />
    </div>
  );
}

// ── Setup (no session running) ───────────────────────────────────────────────
function MinutesInput({ id, label, value, max, onChange }: { id: string; label: string; value: number; max: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const parsed = Number.parseInt(draft, 10);
    setDraft(null);
    if (!Number.isNaN(parsed)) onChange(Math.min(max, Math.max(1, parsed)));
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          className="w-20"
          value={draft ?? String(value)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
        <span className="text-xs text-muted-foreground">min</span>
      </div>
    </div>
  );
}

const COUNTDOWN_PRESETS = [15, 30, 45, 60, 90];

function SetupTimer({
  prefs,
  subjects,
  subjectId,
  starting,
  onStart,
}: {
  prefs: Preferences;
  subjects: { id: string; name: string; icon: string; color: string }[];
  subjectId: string | null;
  starting: boolean;
  onStart: (mode: FocusMode, kind: SessionKind, cycle: number) => void;
}) {
  const { mode, custom, countdownMinutes, upNext, setMode, setSubject, setCustom, setCountdown, setUpNext } = useFocusStore();
  const pending = upNext && upNext.mode === mode ? upNext : null;
  const kind: SessionKind = pending?.kind ?? "focus";
  const cycle = pending?.cycle ?? 1;
  const planned = plannedSeconds(mode, kind, durationsFor(mode, prefs, custom), countdownMinutes);

  useDocumentTitle("Focus Room");

  const begin = () => onStart(mode, kind, cycle);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || isTyping(event.target) || starting) return;
      event.preventDefault();
      begin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const skip = () => {
    if (!pending) return;
    if (pending.kind === "focus") setUpNext(null);
    else setUpNext({ mode, kind: "focus", cycle: pending.kind === "long_break" ? 1 : Math.min(100, pending.cycle + 1) });
  };

  return (
    <div className="flex flex-col gap-6 rounded-3xl border bg-card p-6 shadow-soft sm:p-8">
      <ToggleGroup
        type="single"
        variant="outline"
        value={mode}
        onValueChange={(value) => value && setMode(value as FocusMode)}
        className="w-full flex-wrap sm:w-auto"
        aria-label="Timer mode"
      >
        {FOCUS_MODES.map((m) => (
          <ToggleGroupItem key={m.value} value={m.value} title={m.description} className="flex-1 px-3">
            {m.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <TimerRing ratio={0} kind={kind}>
        <span className="text-sm font-medium text-muted-foreground">
          {pending ? `Up next: ${KIND_LABEL[kind].toLowerCase()}` : mode === "stopwatch" ? "Stopwatch" : KIND_LABEL[kind]}
        </span>
        <span className="tabular mt-1 text-6xl font-semibold tracking-tight sm:text-7xl">{formatClock(planned ?? 0)}</span>
        <span className="mt-2 text-xs text-muted-foreground">{FOCUS_MODES.find((m) => m.value === mode)?.description}</span>
      </TimerRing>

      {isCycleMode(mode) && <CycleDots cycle={cycle} interval={prefs.long_break_interval} />}

      <div className="flex flex-wrap items-end justify-center gap-4">
        {mode === "custom" && !pending && (
          <>
            <MinutesInput id="custom-focus" label="Focus" value={custom.focusMinutes} max={240} onChange={(v) => setCustom({ focusMinutes: v })} />
            <MinutesInput id="custom-short" label="Short break" value={custom.shortBreakMinutes} max={60} onChange={(v) => setCustom({ shortBreakMinutes: v })} />
            <MinutesInput id="custom-long" label="Long break" value={custom.longBreakMinutes} max={120} onChange={(v) => setCustom({ longBreakMinutes: v })} />
          </>
        )}
        {mode === "pomodoro" && !pending && (
          <p className="text-center text-sm text-muted-foreground">
            {prefs.focus_minutes} min focus · {prefs.short_break_minutes} min break · {prefs.long_break_minutes} min long break
            after {pluralize(prefs.long_break_interval, "session")}
          </p>
        )}
        {mode === "countdown" && (
          <div className="flex flex-wrap items-end justify-center gap-2">
            <MinutesInput id="countdown-minutes" label="Length" value={countdownMinutes} max={1440} onChange={setCountdown} />
            {COUNTDOWN_PRESETS.map((m) => (
              <Button key={m} size="sm" variant={m === countdownMinutes ? "secondary" : "ghost"} onClick={() => setCountdown(m)}>
                {m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`}
              </Button>
            ))}
          </div>
        )}
        {kind === "focus" && (
          <div className="space-y-1.5">
            <Label htmlFor="focus-subject" className="text-xs text-muted-foreground">
              Subject
            </Label>
            <Select value={subjectId ?? NO_SUBJECT} onValueChange={(v) => setSubject(v === NO_SUBJECT ? null : v)}>
              <SelectTrigger id="focus-subject" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SUBJECT}>No subject</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {kind === "focus" && features.planner && <FocusTaskPicker />}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button size="lg" className="min-w-44" onClick={begin} disabled={starting}>
          {kind === "focus" ? <Play /> : <Coffee />}
          {kind === "focus" ? (pending ? `Start focus ${((cycle - 1) % prefs.long_break_interval) + 1}` : "Start focus") : `Start ${KIND_LABEL[kind].toLowerCase()}`}
        </Button>
        {pending && (
          <Button size="lg" variant="outline" onClick={skip}>
            <SkipForward /> {pending.kind === "focus" ? "End cycle" : "Skip break"}
          </Button>
        )}
      </div>
      {subjects.length === 0 && kind === "focus" && (
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/subjects?new=subject" className="text-primary underline-offset-4 hover:underline">
            Create a subject
          </Link>{" "}
          to see where your study time goes.
        </p>
      )}
    </div>
  );
}

// ── Side cards ───────────────────────────────────────────────────────────────
function TodayCard() {
  const { data: stats, isPending } = useStudyStats(7);
  const { minutes: goalMinutes } = useDailyGoalMinutes();
  if (isPending) return <Skeleton className="h-36 rounded-2xl" />;
  if (!stats) return null;
  const today = stats.daily.find((d) => d.day === stats.today) ?? { seconds: 0, sessions: 0 };
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft">
      <h2 className="text-sm font-semibold">Today</h2>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-xs text-muted-foreground">Focus</dt>
          <dd className="mt-1 text-xl font-semibold">{formatDuration(today.seconds)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Sessions</dt>
          <dd className="mt-1 text-xl font-semibold">{today.sessions}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Streak</dt>
          <dd className="mt-1 flex items-center gap-1 text-xl font-semibold">
            <Flame className="size-4 text-ember" />
            {stats.streak_current}
          </dd>
        </div>
      </dl>
      {goalMinutes > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {today.seconds >= goalMinutes * 60
            ? "You've reached today's goal."
            : `${formatDuration(goalMinutes * 60 - today.seconds)} to go for today's goal of ${formatDuration(goalMinutes * 60)}.`}
        </p>
      )}
    </section>
  );
}

function WeekCard() {
  const { data: stats } = useStudyStats(7);
  const { minutes: goalMinutes } = useDailyGoalMinutes();
  if (!stats) return <Skeleton className="h-80 rounded-2xl" />;
  return <WeeklyChart daily={stats.daily} today={stats.today} goalMinutes={goalMinutes} />;
}
