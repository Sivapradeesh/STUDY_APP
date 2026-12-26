"use client";

import { ArrowRight, LibraryBig, Plus } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config/features";
import { useSubjects, useSubjectSummaries } from "@/features/subjects/hooks";
import { SubjectIconBadge } from "@/features/subjects/subject-icon";
import { formatDuration, pluralize } from "@/lib/utilities/format";

/** Active subjects with their contents and this week's focus time. */
export function SubjectOverview() {
  const { data: subjects, isPending } = useSubjects();
  const { data: summaries = [] } = useSubjectSummaries(7);
  const byId = new Map(summaries.map((s) => [s.subject_id, s]));

  const active = (subjects ?? []).filter((s) => !s.is_archived);
  const ranked = [...active]
    .sort((a, b) => {
      const sa = byId.get(a.id);
      const sb = byId.get(b.id);
      const focus = (sb?.focus_seconds ?? 0) - (sa?.focus_seconds ?? 0);
      if (focus !== 0) return focus;
      if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
      return (sb?.last_activity_at ?? b.updated_at).localeCompare(sa?.last_activity_at ?? a.updated_at);
    })
    .slice(0, 6);
  const maxFocus = Math.max(...ranked.map((s) => byId.get(s.id)?.focus_seconds ?? 0), 1);

  return (
    <section aria-labelledby="subjects-heading" className="rounded-2xl border bg-card p-5 shadow-soft">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 id="subjects-heading" className="font-semibold">
            Your subjects
          </h2>
          <p className="text-sm text-muted-foreground">
            {features.focus ? "Focus time over the last 7 days" : "Most recently active first"}
          </p>
        </div>
        {active.length > 0 && (
          <Button asChild variant="ghost" size="sm">
            <Link href="/subjects">
              All subjects <ArrowRight />
            </Link>
          </Button>
        )}
      </div>

      {isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-xl" />
          ))}
        </div>
      ) : active.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
          <LibraryBig className="size-6 text-muted-foreground" aria-hidden />
          <p className="max-w-xs text-sm text-muted-foreground">
            Add the subjects you are studying this term to organise folders, notes and files.
          </p>
          <Button asChild size="sm">
            <Link href="/subjects?new=subject">
              <Plus /> Create subject
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-1">
          {ranked.map((subject) => {
            const summary = byId.get(subject.id);
            const parts = [pluralize(summary?.folder_count ?? 0, "folder")];
            if (features.notes) parts.push(pluralize(summary?.note_count ?? 0, "note"));
            if (features.documents) parts.push(pluralize(summary?.document_count ?? 0, "file"));
            const focus = summary?.focus_seconds ?? 0;
            return (
              <li key={subject.id}>
                <Link
                  href={`/subjects/${subject.id}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <SubjectIconBadge icon={subject.icon} color={subject.color} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{subject.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{parts.join(" · ")}</p>
                  </div>
                  {features.focus && (
                    <div className="flex w-28 shrink-0 flex-col items-end gap-1 sm:w-36">
                      <span className="text-xs text-muted-foreground">{formatDuration(focus)}</span>
                      <span className="h-1.5 w-full overflow-hidden rounded-full bg-chart-1/15" aria-hidden>
                        <span className="block h-full rounded-full bg-chart-1" style={{ width: `${(focus / maxFocus) * 100}%` }} />
                      </span>
                    </div>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
