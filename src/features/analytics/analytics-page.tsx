"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, ChartNoAxesColumn, Clock, Download, FileDown, Flame, Target, Timer } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { subjectColor } from "@/config/subject-appearance";
import { useStudyStats } from "@/features/dashboard/use-study-stats";
import { downloadBlob } from "@/features/notes/export";
import { useCompletions, useTasks } from "@/features/planner/hooks";
import { useGoals } from "@/features/profile/use-goals";
import { useSubjects } from "@/features/subjects/hooks";
import { useProfile, useTimeZone } from "@/hooks/use-profile";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { dayKey, formatDayKey, todayKey } from "@/lib/utilities/dates";
import { formatDuration, pluralize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { fetchStudyAnalytics, type StudyAnalytics } from "@/services/stats";
import {
  bucketize,
  buildCsvReport,
  defaultGrouping,
  goalCompletion,
  longestActiveRun,
  modeLabel,
  RANGES,
  rangeBounds,
  WEEKDAYS,
  type Bucket,
  type GoalResult,
  type RangeKey,
} from "./report";

type Grouping = "day" | "week" | "month";

function useAnalytics(from: string, to: string) {
  return useQuery({
    queryKey: qk.stats(`analytics-${from}-${to}`),
    queryFn: () => fetchStudyAnalytics(getSupabase(), from, to),
    staleTime: 60_000,
  });
}

/** Planner items ticked off inside the range: one-off tasks by completion day, repeating ones by date. */
function useTasksCompleted(from: string, to: string, zone: string) {
  const tasks = useTasks();
  const completions = useCompletions();
  const count = useMemo(() => {
    const oneOff = (tasks.data ?? []).filter((t) => !t.recurrence_rule && t.status === "done" && t.completed_at).filter((t) => {
      const d = dayKey(t.completed_at as string, zone);
      return d >= from && d <= to;
    }).length;
    const repeats = (completions.data ?? []).filter((c) => c.occurrence_date >= from && c.occurrence_date <= to).length;
    return oneOff + repeats;
  }, [tasks.data, completions.data, from, to, zone]);
  return { count, isPending: tasks.isPending || completions.isPending };
}

export function AnalyticsPage() {
  const zone = useTimeZone();
  const [range, setRange] = useState<RangeKey>("30d");
  const [grouping, setGrouping] = useState<Grouping | null>(null);
  const today = todayKey(zone);
  const { from, to } = rangeBounds(range, today);

  const analytics = useAnalytics(from, to);
  const stats = useStudyStats(7);
  const goals = useGoals();
  const subjects = useSubjects();
  const tasksDone = useTasksCompleted(from, to, zone);
  const { data: profile } = useProfile();
  const since = profile?.created_at ? dayKey(profile.created_at, zone) : undefined;

  const subjectMap = useMemo(() => new Map((subjects.data ?? []).map((s) => [s.id, s])), [subjects.data]);
  const subjectName = (id: string | null) => (id ? (subjectMap.get(id)?.name ?? "Deleted subject") : "No subject");

  const goalResults: GoalResult[] = useMemo(() => {
    if (!analytics.data) return [];
    const overall = (goals.data ?? []).filter((g) => g.subject_id === null);
    const minutesFor = (p: "daily" | "weekly" | "monthly") => overall.find((g) => g.period === p)?.target_minutes ?? 0;
    return goalCompletion(analytics.data.daily, [
      { period: "daily", minutes: minutesFor("daily") },
      { period: "weekly", minutes: minutesFor("weekly") },
      { period: "monthly", minutes: minutesFor("monthly") },
    ], since);
  }, [analytics.data, goals.data, since]);

  const exportReport = () => {
    if (!analytics.data) return;
    const text = buildCsvReport(analytics.data, subjectName, goalResults, tasksDone.count);
    downloadBlob(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }), `pulsera-report-${from}-to-${to}.csv`);
    toast.success("Report downloaded");
  };

  const activeGrouping = grouping ?? defaultGrouping(range);
  const [makingPdf, setMakingPdf] = useState(false);

  const exportPdf = async () => {
    if (!analytics.data) return;
    setMakingPdf(true);
    try {
      const { buildPdfReport } = await import("./pdf-report");
      const bytes = await buildPdfReport({
        data: analytics.data,
        rangeLabel: RANGES.find((r) => r.value === range)?.label ?? "",
        grouping: activeGrouping,
        goals: goalResults,
        tasksCompleted: tasksDone.isPending ? null : tasksDone.count,
        streak: stats.data ? { current: stats.data.streak_current, longest: stats.data.streak_longest } : null,
        subjectName,
        formatDay: (key) => formatDayKey(key, { day: "numeric", month: "short", year: "numeric" }),
        generatedLabel: new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone }),
      });
      downloadBlob(new Blob([bytes as BlobPart], { type: "application/pdf" }), `pulsera-report-${from}-to-${to}.pdf`);
      toast.success("PDF report downloaded");
    } catch {
      toast.error("The PDF report couldn't be created. Try again, or export a CSV instead.");
    } finally {
      setMakingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Your real focus time, from the sessions you record in the Focus Room."
        actions={
          <>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={range}
              onValueChange={(v) => {
                if (!v) return;
                setRange(v as RangeKey);
                setGrouping(null);
              }}
              aria-label="Date range"
            >
              {RANGES.map((r) => (
                <ToggleGroupItem key={r.value} value={r.value}>
                  {r.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button variant="outline" size="sm" onClick={exportReport} disabled={!analytics.data}>
              <Download /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => void exportPdf()} disabled={!analytics.data || makingPdf}>
              {makingPdf ? <Spinner /> : <FileDown />} Export PDF
            </Button>
          </>
        }
      />

      {analytics.isPending ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : analytics.isError || !analytics.data ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
          Your analytics couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => analytics.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <Report
          data={analytics.data}
          grouping={activeGrouping}
          onGrouping={setGrouping}
          streak={stats.data ? { current: stats.data.streak_current, longest: stats.data.streak_longest } : null}
          goals={goalResults}
          tasksCompleted={tasksDone.isPending ? null : tasksDone.count}
          subjectName={subjectName}
          subjectColorKey={(id) => (id ? subjectMap.get(id)?.color : undefined)}
          rangeLabel={RANGES.find((r) => r.value === range)?.label ?? ""}
        />
      )}
    </div>
  );
}

function Tile({ icon, label, value, detail }: { icon: ReactNode; label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="space-y-1 rounded-2xl border bg-card p-4 shadow-soft">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="text-2xl font-semibold tracking-tight tabular">{value}</p>
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
    </div>
  );
}

function Section({ title, description, actions, children, className }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 shadow-soft", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Report({
  data,
  grouping,
  onGrouping,
  streak,
  goals,
  tasksCompleted,
  subjectName,
  subjectColorKey,
  rangeLabel,
}: {
  data: StudyAnalytics;
  grouping: Grouping;
  onGrouping: (g: Grouping) => void;
  streak: { current: number; longest: number } | null;
  goals: GoalResult[];
  tasksCompleted: number | null;
  subjectName: (id: string | null) => string;
  subjectColorKey: (id: string | null) => string | undefined;
  rangeLabel: string;
}) {
  const t = data.totals;

  if (t.sessions === 0) {
    return (
      <Empty className="rounded-2xl border border-dashed py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ChartNoAxesColumn />
          </EmptyMedia>
          <EmptyTitle>No focus sessions in the last {rangeLabel}</EmptyTitle>
          <EmptyDescription>Start a timer in the Focus Room. Your charts fill in from real sessions only.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href="/focus">
              <Timer /> Open the Focus Room
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const buckets = bucketize(data.daily, grouping);
  const activeDays = data.daily.filter((d) => d.seconds > 0).length;
  const dailyAverage = activeDays ? Math.round(t.seconds / data.daily.length) : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={<Clock className="size-4" aria-hidden />} label="Focus time" value={formatDuration(t.seconds)} detail={dailyAverage < 60 ? "Under a minute a day on average" : `${formatDuration(dailyAverage)} a day on average`} />
        <Tile
          icon={<Timer className="size-4" aria-hidden />}
          label="Focus sessions"
          value={t.sessions}
          detail={`${t.completed} completed · ${t.stopped} stopped early · average ${formatDuration(t.average_seconds)}`}
        />
        <Tile
          icon={<Flame className="size-4" aria-hidden />}
          label="Study streak"
          value={streak ? pluralize(streak.current, "day") : "—"}
          detail={`${pluralize(t.active_days, "active day")} in range · best run ${pluralize(longestActiveRun(data.daily), "day")}${streak ? ` · best ever ${pluralize(streak.longest, "day")}` : ""}`}
        />
        <Tile
          icon={<CheckCircle2 className="size-4" aria-hidden />}
          label="Planner items done"
          value={tasksCompleted ?? "—"}
          detail={`Longest session ${formatDuration(t.longest_seconds)} · ${pluralize(t.interruptions, "interruption")}`}
        />
      </div>

      <Section
        title="Study time"
        description={`${formatDuration(t.seconds)} of focus in the last ${rangeLabel}`}
        actions={
          <ToggleGroup type="single" size="sm" variant="outline" value={grouping} onValueChange={(v) => v && onGrouping(v as Grouping)} aria-label="Group by">
            <ToggleGroupItem value="day">Daily</ToggleGroupItem>
            <ToggleGroupItem value="week">Weekly</ToggleGroupItem>
            <ToggleGroupItem value="month">Monthly</ToggleGroupItem>
          </ToggleGroup>
        }
      >
        <TimeChart buckets={buckets} />
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Goals" description="Periods in this range that reached your goal">
          {goals.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No study goals set.{" "}
              <Link href="/settings" className="underline underline-offset-2 hover:text-foreground">
                Set a daily, weekly or monthly goal
              </Link>
              .
            </p>
          ) : (
            <ul className="space-y-4">
              {goals.map((g) => {
                const unit = g.period === "daily" ? "day" : g.period === "weekly" ? "week" : "month";
                const pct = g.total ? Math.round((g.met / g.total) * 100) : 0;
                return (
                  <li key={g.period} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Target className="size-4 text-muted-foreground" aria-hidden />
                        {formatDuration(g.targetMinutes * 60)} a {unit}
                      </span>
                      <span className="text-muted-foreground tabular">
                        {g.met} of {pluralize(g.total, unit)} · {pct}%
                      </span>
                    </div>
                    <Progress value={pct} aria-label={`${g.period} goal reached in ${pct}% of ${unit}s`} />
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="By subject" description="Where your focus time went">
          <ul className="space-y-3">
            {data.by_subject.map((s) => {
              const pct = t.seconds ? (s.seconds / t.seconds) * 100 : 0;
              return (
                <li key={s.subject_id ?? "none"} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn("size-2.5 shrink-0 rounded-full", s.subject_id ? subjectColor(subjectColorKey(s.subject_id)).swatch : "bg-muted-foreground/40")} aria-hidden />
                      <span className="truncate">{subjectName(s.subject_id)}</span>
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular">
                      {formatDuration(s.seconds)} · {pluralize(s.sessions, "session")}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-chart-1" style={{ width: `${Math.max(pct, 1)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Time of day" description="When you usually focus">
          <SmallBars
            label="Focus minutes by hour of day"
            points={Array.from({ length: 24 }, (_, h) => {
              const row = data.by_hour.find((x) => x.hour === h);
              return { label: `${String(h).padStart(2, "0")}:00`, tick: h % 6 === 0 ? `${h}:00` : "", seconds: row?.seconds ?? 0, sessions: row?.sessions ?? 0 };
            })}
          />
        </Section>
        <Section title="Day of week" description="Which days you study most">
          <SmallBars
            label="Focus minutes by weekday"
            points={WEEKDAYS.map((w, i) => {
              const row = data.by_weekday.find((x) => x.weekday === i + 1);
              return { label: w, tick: w, seconds: row?.seconds ?? 0, sessions: row?.sessions ?? 0 };
            })}
          />
        </Section>
      </div>

      <Section title="Focus sessions by timer" description={`${formatDuration(t.break_seconds)} of breaks · ${pluralize(t.pauses, "pause")}`}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Timer</TableHead>
              <TableHead className="text-right">Focus time</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.by_mode.map((m) => (
              <TableRow key={m.mode}>
                <TableCell>{modeLabel(m.mode)}</TableCell>
                <TableCell className="text-right tabular">{formatDuration(m.seconds)}</TableCell>
                <TableCell className="text-right tabular">{m.sessions}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarCheck className="size-3.5" aria-hidden />
        Dates use your time zone ({data.time_zone}). Planner items count ticks made in this range.
      </p>
    </div>
  );
}

function axis(peakMinutes: number) {
  const step = peakMinutes <= 60 ? 15 : peakMinutes <= 180 ? 30 : peakMinutes <= 600 ? 120 : peakMinutes <= 1800 ? 300 : 600;
  const top = Math.max(step, Math.ceil(peakMinutes / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  return { top, ticks, format: (v: number) => (step >= 60 ? `${v / 60}h` : `${v}m`) };
}

type Point = { label: string; minutes: number; sessions: number };

function PointTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Point;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lift">
      <p className="text-sm font-semibold">{formatDuration(p.minutes * 60)}</p>
      <p className="text-muted-foreground">{p.label}</p>
      <p className="text-muted-foreground">{pluralize(p.sessions, "session")}</p>
    </div>
  );
}

function TimeChart({ buckets }: { buckets: Bucket[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const data: Point[] = buckets.map((b) => ({ label: b.label, minutes: Math.round(b.seconds / 60), sessions: b.sessions }));
  const { top, ticks, format } = axis(Math.max(1, ...data.map((d) => d.minutes)));

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ToggleGroup type="single" size="sm" variant="outline" value={view} onValueChange={(v) => v && setView(v as "chart" | "table")} aria-label="Show as">
          <ToggleGroupItem value="chart">Chart</ToggleGroupItem>
          <ToggleGroupItem value="table">Table</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {view === "chart" ? (
        <figure className="h-64" aria-label="Focus minutes over time">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
              <YAxis ticks={ticks} domain={[0, top]} tickFormatter={format} tickLine={false} axisLine={false} width={40} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
              <Tooltip cursor={{ fill: "var(--muted)", fillOpacity: 0.7 }} content={(props) => <PointTooltip {...props} />} />
              <Bar dataKey="minutes" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} maxBarSize={32} activeBar={{ fillOpacity: 0.8 }} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <div className="max-h-80 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead className="text-right">Focus time</TableHead>
                <TableHead className="text-right">Sessions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((d) => (
                <TableRow key={d.label}>
                  <TableCell>{d.label}</TableCell>
                  <TableCell className="text-right tabular">{formatDuration(d.minutes * 60)}</TableCell>
                  <TableCell className="text-right tabular">{d.sessions}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function SmallBars({ points, label }: { points: { label: string; tick: string; seconds: number; sessions: number }[]; label: string }) {
  const data = points.map((p) => ({ ...p, minutes: Math.round(p.seconds / 60) }));
  const { top, ticks, format } = axis(Math.max(1, ...data.map((d) => d.minutes)));
  return (
    <figure className="h-48" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="tick" interval={0} tickLine={false} axisLine={false} tickMargin={8} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
          <YAxis ticks={ticks} domain={[0, top]} tickFormatter={format} tickLine={false} axisLine={false} width={40} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
          <Tooltip cursor={{ fill: "var(--muted)", fillOpacity: 0.7 }} content={(props) => <PointTooltip {...props} />} />
          <Bar dataKey="minutes" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
