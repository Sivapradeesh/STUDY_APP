"use client";

import { History, MoreHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { SubjectIconBadge } from "@/features/subjects/subject-icon";
import { useSubjects } from "@/features/subjects/hooks";
import { useNow } from "@/hooks/use-now";
import { useTimeZone } from "@/hooks/use-profile";
import { dayKey, formatDayKey, relativeDayLabel } from "@/lib/utilities/dates";
import { formatDuration, pluralize } from "@/lib/utilities/format";
import type { StudySession } from "@/services/focus";
import { FOCUS_MODES, KIND_LABEL, type SessionKind } from "./focus-plan";
import { useDeleteSession, useSessionHistory } from "./use-focus";

function timeOfDay(iso: string, zone: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso));
}

/** Recent finished sessions, grouped by day in the user's time zone. */
export function SessionHistory() {
  const history = useSessionHistory();
  const { data: subjects } = useSubjects();
  const zone = useTimeZone();
  const now = useNow("minute");
  const remove = useDeleteSession();
  const [toDelete, setToDelete] = useState<StudySession | null>(null);

  const sessions = history.data?.pages.flat() ?? [];
  const today = now ? dayKey(now, zone) : null;
  const groups = new Map<string, StudySession[]>();
  for (const s of sessions) {
    const key = dayKey(Date.parse(s.started_at), zone);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <History className="size-4 text-muted-foreground" /> History
      </h2>

      {history.isPending ? (
        <div className="mt-4 space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-lg" />
          ))}
        </div>
      ) : history.isError ? (
        <div className="mt-4 flex items-center justify-between gap-2 text-sm text-muted-foreground">
          History couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => history.refetch()}>
            Try again
          </Button>
        </div>
      ) : sessions.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Finished sessions will appear here.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {[...groups.entries()].map(([day, items]) => {
            const focusSeconds = items.filter((s) => s.kind === "focus").reduce((sum, s) => sum + s.duration_seconds, 0);
            return (
              <div key={day}>
                <div className="mb-1.5 flex items-baseline justify-between text-xs text-muted-foreground">
                  <span className="font-medium">{today ? relativeDayLabel(day, today) : formatDayKey(day)}</span>
                  <span>{formatDuration(focusSeconds)} focus</span>
                </div>
                <ul className="divide-y">
                  {items.map((s) => {
                    const subject = subjects?.find((x) => x.id === s.subject_id);
                    const kind = s.kind as SessionKind;
                    return (
                      <li key={s.id} className="flex items-center gap-3 py-2">
                        {kind === "focus" && subject ? (
                          <SubjectIconBadge icon={subject.icon} color={subject.color} size="sm" />
                        ) : (
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
                            {kind === "focus" ? "F" : "B"}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {kind === "focus" ? (subject?.name ?? "Focus") : KIND_LABEL[kind]}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {timeOfDay(s.started_at, zone)} · {FOCUS_MODES.find((m) => m.value === s.mode)?.label ?? s.mode}
                            {s.status === "stopped" && " · ended early"}
                            {s.interruption_count > 0 && ` · ${pluralize(s.interruption_count, "interruption")}`}
                          </p>
                        </div>
                        <span className="tabular text-sm">{formatDuration(s.duration_seconds)}</span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-7" aria-label="Session actions">
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(s)}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {history.hasNextPage && (
            <Button variant="outline" size="sm" className="w-full" onClick={() => history.fetchNextPage()} disabled={history.isFetchingNextPage}>
              {history.isFetchingNextPage ? "Loading…" : "Show more"}
            </Button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this session?"
        description="Its time will be removed from your statistics. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          await remove.mutateAsync({ id: toDelete.id });
          setToDelete(null);
          toast.success("Session deleted.");
        }}
      />
    </section>
  );
}
