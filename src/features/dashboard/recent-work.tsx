"use client";

import { NotebookPen, PenLine } from "lucide-react";
import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config/features";
import { DocumentIcon } from "@/features/documents/document-icon";
import { useDocuments } from "@/features/documents/hooks";
import { useNotes } from "@/features/notes/hooks";
import { useTimeZone } from "@/hooks/use-profile";
import { dayKey, formatDayKey, relativeDayLabel, todayKey } from "@/lib/utilities/dates";

const LIMIT = 5;

function when(iso: string, zone: string) {
  const key = dayKey(iso, zone);
  const today = todayKey(zone);
  const label = relativeDayLabel(key, today);
  return label || formatDayKey(key);
}

function Column({ title, href, children, empty }: { title: string; href: string; children: React.ReactNode[]; empty: string }) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <Link href={href} className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
          View all
        </Link>
      </div>
      {children.length ? <ul className="space-y-1">{children}</ul> : <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">{empty}</p>}
    </div>
  );
}

/** The notes edited and documents opened most recently, from the user's own data. */
export function RecentWork() {
  const zone = useTimeZone();
  const notes = useNotes();
  const documents = useDocuments();
  if (!features.notes && !features.documents) return null;

  const recentNotes = [...(notes.data?.notes ?? [])]
    .sort((a, b) => (b.last_edited_at ?? b.created_at).localeCompare(a.last_edited_at ?? a.created_at))
    .slice(0, LIMIT);
  const recentDocs = [...(documents.data?.documents ?? [])]
    .sort((a, b) => (b.last_opened_at ?? b.created_at).localeCompare(a.last_opened_at ?? a.created_at))
    .slice(0, LIMIT);

  const row = "flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

  return (
    <section aria-labelledby="recent-heading" className="rounded-2xl border bg-card p-5 shadow-soft">
      <h2 id="recent-heading" className="mb-4 font-semibold">
        Recent work
      </h2>
      <div className="grid gap-6 md:grid-cols-2">
        {features.notes &&
          (notes.isPending ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (
            <Column title="Notes" href="/notes" empty="No notes yet.">
              {recentNotes.map((n) => (
                <li key={n.id}>
                  <Link href={`/notes/open?id=${n.id}`} className={row}>
                    {n.note_type === "handwritten" ? <PenLine className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <NotebookPen className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate">{n.title || "Untitled note"}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{when(n.last_edited_at ?? n.created_at, zone)}</span>
                  </Link>
                </li>
              ))}
            </Column>
          ))}
        {features.documents &&
          (documents.isPending ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (
            <Column title="Documents" href="/documents" empty="No documents yet.">
              {recentDocs.map((d) => (
                <li key={d.id}>
                  <Link href={`/documents/view?id=${d.id}`} className={row}>
                    <DocumentIcon kind={d.kind} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{d.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{when(d.last_opened_at ?? d.created_at, zone)}</span>
                  </Link>
                </li>
              ))}
            </Column>
          ))}
      </div>
    </section>
  );
}
