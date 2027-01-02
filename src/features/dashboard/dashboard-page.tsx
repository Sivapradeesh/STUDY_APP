"use client";

import { Flame, LayoutGrid, Play, Target, Timer, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config/features";
import { ChallengesCard } from "@/features/achievements/challenges";
import { PlannerTodayCard } from "@/features/planner/today-card";
import { useDailyGoalMinutes } from "@/features/profile/use-goals";
import { useNow } from "@/hooks/use-now";
import { usePreferences, useProfile, useTimeZone } from "@/hooks/use-profile";
import { greetingFor, longDate } from "@/lib/utilities/dates";
import { firstName, formatDuration, pluralize } from "@/lib/utilities/format";
import type { StudyStats } from "@/services/stats";
import { CustomiseDashboardDialog } from "./customise-dialog";
import { GoalRing } from "./goal-ring";
import { DASHBOARD_SECTIONS, layoutRows, parseLayout, type SectionId } from "./layout";
import { QuickActionsGrid } from "./quick-actions-grid";
import { RecentWork } from "./recent-work";
import { SubjectOverview } from "./subject-overview";
import { useStudyStats } from "./use-study-stats";
import { WeeklyChart } from "./weekly-chart";

export function DashboardPage() {
  const now = useNow("minute");
  const zone = useTimeZone();
  const { data: profile } = useProfile();
  const name = firstName(profile?.full_name);
  const preferences = usePreferences();
  const [customising, setCustomising] = useState(false);
  const layout = parseLayout(preferences.data?.dashboard_layout);
  const rows = layoutRows(layout, (id) => features[DASHBOARD_SECTIONS.find((s) => s.id === id)!.feature]);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          {now ? (
            <>
              <p className="text-sm text-muted-foreground">{longDate(now, zone)}</p>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {greetingFor(now, zone)}
                {name && `, ${name}`}
              </h1>
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-8 w-64" />
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="lg" onClick={() => setCustomising(true)} disabled={preferences.isPending}>
            <LayoutGrid /> Customise
          </Button>
          {features.focus && (
            <Button asChild size="lg">
              <Link href="/focus">
                <Play /> Start studying
              </Link>
            </Button>
          )}
        </div>
      </header>

      {preferences.isPending ? (
        <Skeleton className="h-28 rounded-2xl" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Every section is hidden.{" "}
          <button type="button" className="font-medium text-foreground underline underline-offset-2" onClick={() => setCustomising(true)}>
            Customise the dashboard
          </button>{" "}
          to bring some back.
        </div>
      ) : (
        rows.map((row) =>
          row.length === 2 ? (
            <div key={row.join("+")} className="grid gap-6 xl:grid-cols-2">
              <Section id={row[0]} />
              <Section id={row[1]} />
            </div>
          ) : (
            <Section key={row[0]} id={row[0]} />
          ),
        )
      )}

      <CustomiseDashboardDialog open={customising} onOpenChange={setCustomising} layout={layout} />
    </div>
  );
}

function Section({ id }: { id: SectionId }) {
  switch (id) {
    case "summary":
      return <StudySummary />;
    case "quickActions":
      return <QuickActionsGrid />;
    case "planner":
      return <PlannerTodayCard />;
    case "challenges":
      return <ChallengesCard />;
    case "weekly":
      return <WeeklySection />;
    case "subjects":
      return <SubjectOverview />;
    case "recent":
      return <RecentWork />;
  }
}

function StatTile({ icon, label, value, detail, aside }: { icon: ReactNode; label: string; value: ReactNode; detail?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-soft">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {icon}
          {label}
        </p>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
        {detail && <p className="truncate text-xs text-muted-foreground">{detail}</p>}
      </div>
      {aside}
    </div>
  );
}

function todayOf(stats: StudyStats) {
  return stats.daily.find((d) => d.day === stats.today) ?? { day: stats.today, seconds: 0, sessions: 0 };
}

function StudySummary() {
  const { data: stats, isPending, isError, refetch } = useStudyStats(7);
  const { minutes: goalMinutes, isPending: goalPending } = useDailyGoalMinutes();

  if (isPending || goalPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (isError || !stats) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
        Your study statistics couldn&apos;t be loaded.
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const today = todayOf(stats);
  const weekSeconds = stats.daily.reduce((sum, d) => sum + d.seconds, 0);
  const weekSessions = stats.daily.reduce((sum, d) => sum + d.sessions, 0);
  const goalSeconds = goalMinutes * 60;
  const remaining = Math.max(goalSeconds - today.seconds, 0);
  const thresholdMinutes = Math.round(stats.threshold_seconds / 60);

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        icon={<Target className="size-4" aria-hidden />}
        label="Today's goal"
        value={goalMinutes > 0 ? `${formatDuration(today.seconds)} of ${formatDuration(goalSeconds)}` : formatDuration(today.seconds)}
        detail={
          goalMinutes === 0 ? (
            <Link href="/settings" className="underline underline-offset-2 hover:text-foreground">
              Set a daily goal
            </Link>
          ) : remaining === 0 ? (
            "Goal reached. Nice work!"
          ) : (
            `${formatDuration(remaining)} to go`
          )
        }
        aside={goalMinutes > 0 ? <GoalRing value={today.seconds} max={goalSeconds} label="Progress towards today's goal" /> : undefined}
      />
      <StatTile
        icon={<Timer className="size-4" aria-hidden />}
        label="Total study time"
        value={formatDuration(stats.total_seconds)}
        detail={`${formatDuration(weekSeconds)} in the last 7 days`}
      />
      <StatTile
        icon={<TrendingUp className="size-4" aria-hidden />}
        label="Sessions today"
        value={today.sessions}
        detail={`${pluralize(weekSessions, "session")} in the last 7 days · ${stats.total_sessions} in total`}
      />
      <StatTile
        icon={<Flame className="size-4" aria-hidden />}
        label="Study streak"
        value={pluralize(stats.streak_current, "day")}
        detail={
          stats.today_met
            ? `Today counts · best ${pluralize(stats.streak_longest, "day")}`
            : `Study ${thresholdMinutes} min today to keep it going`
        }
      />
    </div>
  );
}

function WeeklySection() {
  const { data: stats } = useStudyStats(7);
  const { minutes: goalMinutes } = useDailyGoalMinutes();
  if (!stats) return <Skeleton className="h-80 rounded-2xl" />;
  return <WeeklyChart daily={stats.daily} today={stats.today} goalMinutes={goalMinutes} />;
}
