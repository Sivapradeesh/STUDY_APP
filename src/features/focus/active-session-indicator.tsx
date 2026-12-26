"use client";

import { Pause, Timer } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useSidebar } from "@/components/ui/sidebar";
import { features } from "@/config/features";
import { useNow } from "@/hooks/use-now";
import { elapsedSeconds, remainingSeconds } from "@/lib/domain/timer";
import { formatClock } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { useFocusStore } from "./focus-store";
import { useActiveSession, useSessionRealtime, type StudySession } from "./use-active-session";

/** Same arithmetic as the Focus Room, so both clocks always show the same second. */
function useClockLabel(session: StudySession | null | undefined) {
  const tick = useNow("second");
  const clockOffset = useFocusStore((s) => s.clockOffset);
  if (!session || tick === 0) return null;
  const now = tick - (clockOffset?.sessionId === session.id ? clockOffset.ms : 0);
  const remaining = remainingSeconds(session, now);
  return formatClock(remaining == null ? Math.floor(elapsedSeconds(session, now)) : Math.ceil(remaining));
}

function sessionLabel(session: StudySession) {
  if (session.kind === "short_break") return "Short break";
  if (session.kind === "long_break") return "Long break";
  return "Focus";
}

/** Compact timer shown in the top bar while a session runs anywhere in the app. */
export function ActiveSessionPill() {
  if (!features.focus) return null;
  return <ActiveSessionPillInner />;
}

function ActiveSessionPillInner() {
  const pathname = usePathname();
  const { data: session } = useActiveSession();
  const clock = useClockLabel(session);
  if (!session || !clock || pathname.startsWith("/focus")) return null;
  const paused = session.status === "paused";

  return (
    <Link
      href="/focus"
      className={cn(
        "tabular mr-1 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors",
        paused ? "bg-muted text-muted-foreground" : "bg-primary/12 text-primary hover:bg-primary/18",
      )}
      aria-label={`${sessionLabel(session)} session ${paused ? "paused" : "running"}, ${clock}`}
    >
      {paused ? <Pause className="size-3.5" /> : <span className="size-2 animate-pulse rounded-full bg-primary" />}
      {clock}
    </Link>
  );
}

/** Larger card at the bottom of the sidebar. */
export function ActiveSessionSidebarCard() {
  if (!features.focus) return null;
  return <ActiveSessionSidebarCardInner />;
}

function ActiveSessionSidebarCardInner() {
  const { state } = useSidebar();
  const { data: session } = useActiveSession();
  const clock = useClockLabel(session);
  if (!session || !clock || state === "collapsed") return null;
  const paused = session.status === "paused";

  return (
    <Link
      href="/focus"
      className="mx-2 flex items-center gap-3 rounded-xl border bg-card p-3 text-sm shadow-soft transition-colors hover:bg-muted"
    >
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary/12 text-primary">
        <Timer className="size-4.5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">
          {sessionLabel(session)} · {paused ? "paused" : "running"}
        </span>
        <span className="tabular block text-base font-semibold">{clock}</span>
      </span>
    </Link>
  );
}

/** Mounted once in the app shell: live updates for the session from other devices. */
export function FocusSync() {
  if (!features.focus) return null;
  return <FocusSyncInner />;
}

function FocusSyncInner() {
  useSessionRealtime();
  return null;
}
