"use client";

import { Lock, Trophy } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useTimeZone } from "@/hooks/use-profile";
import { formatDayKey, dayKey } from "@/lib/utilities/dates";
import { cn } from "@/lib/utils";
import type { AchievementRow } from "@/services/achievements";
import { ACHIEVEMENT_GROUPS, achievementInfo, formatProgress } from "./catalogue";
import { ChallengeList } from "./challenges";
import { useAchievements } from "./hooks";

export function AchievementsRoute() {
  const achievements = useAchievements();
  const rows = achievements.data ?? [];
  const unlocked = rows.filter((r) => r.unlocked_at).length;

  return (
    <div className="space-y-8">
      <PageHeader title="Achievements" description="Badges earned from your own study activity, and three small challenges each day." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="badges-heading" className="@container order-2 space-y-6 lg:order-1">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 id="badges-heading" className="text-lg font-semibold">
                Badges
              </h2>
              <p className="text-sm text-muted-foreground">
                {achievements.data ? `${unlocked} of ${rows.length} unlocked` : "Checking your progress…"}
              </p>
            </div>
            {achievements.data && <Progress value={(unlocked / Math.max(rows.length, 1)) * 100} className="h-2 w-full sm:w-56" aria-label={`${unlocked} of ${rows.length} badges unlocked`} />}
          </div>

          {achievements.isPending ? (
            <div className="grid gap-3 @md:grid-cols-2 @4xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-32 rounded-2xl" />
              ))}
            </div>
          ) : achievements.isError ? (
            <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
              Your achievements couldn&apos;t be loaded.
              <Button variant="outline" size="sm" onClick={() => achievements.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            ACHIEVEMENT_GROUPS.map((group) => {
              const items = rows.filter((r) => achievementInfo(r.code).group === group);
              if (!items.length) return null;
              return (
                <div key={group} className="space-y-3">
                  <h3 className="text-sm font-medium text-muted-foreground">{group}</h3>
                  <ul className="grid gap-3 @md:grid-cols-2 @4xl:grid-cols-3">
                    {items.map((row) => (
                      <AchievementCard key={row.code} row={row} />
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>

        <aside aria-labelledby="today-heading" className="order-1 h-fit space-y-3 rounded-2xl border bg-card p-4 shadow-soft sm:p-5 lg:sticky lg:top-20 lg:order-2">
          <div>
            <h2 id="today-heading" className="font-semibold">
              Today&apos;s challenges
            </h2>
            <p className="text-xs text-muted-foreground">They update as you study and reset at midnight in your time zone.</p>
          </div>
          <ChallengeList />
        </aside>
      </div>
    </div>
  );
}

function AchievementCard({ row }: { row: AchievementRow }) {
  const zone = useTimeZone();
  const info = achievementInfo(row.code);
  const Icon = info.icon;
  const unlocked = !!row.unlocked_at;
  const pct = Math.min(100, (Number(row.progress) / Math.max(Number(row.target), 1)) * 100);
  return (
    <li className={cn("flex gap-3 rounded-2xl border bg-card p-4 shadow-soft", !unlocked && "bg-card/60")}>
      <span
        className={cn(
          "relative flex size-11 shrink-0 items-center justify-center rounded-full",
          unlocked ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground/70",
        )}
      >
        <Icon className="size-5" aria-hidden />
        {!unlocked && <Lock className="absolute -right-0.5 -bottom-0.5 size-4 rounded-full bg-card p-0.5 text-muted-foreground" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          {info.title}
          {unlocked && <Trophy className="size-3.5 text-primary" aria-label="Unlocked" />}
        </p>
        <p className="text-xs text-muted-foreground">{info.description}</p>
        {unlocked ? (
          <p className="text-xs text-primary">Unlocked {formatDayKey(dayKey(row.unlocked_at!, zone), { day: "numeric", month: "short", year: "numeric" })}</p>
        ) : (
          <div className="space-y-1 pt-1">
            <Progress value={pct} className="h-1.5" aria-label={`${info.title}: ${formatProgress(row.code, Number(row.progress), Number(row.target))}`} />
            <p className="text-[11px] text-muted-foreground tabular">{formatProgress(row.code, Number(row.progress), Number(row.target))}</p>
          </div>
        )}
      </div>
    </li>
  );
}
