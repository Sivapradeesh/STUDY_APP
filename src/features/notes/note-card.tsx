"use client";

import { EllipsisVertical, FilePenLine, FolderInput, NotebookPen, Star, Trash2 } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import type { NoteSummary } from "@/services/notes";
import { noteHref } from "./new-note-dialog";

export function relativeTime(iso: string, now: number): string {
  if (!now) return "";
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(seconds / 86400), "day");
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: abs > 86400 * 300 ? "numeric" : undefined }).format(new Date(iso));
}

export type NoteActions = {
  onFavorite?: (note: NoteSummary) => void;
  onMove?: (note: NoteSummary) => void;
  onTrash?: (note: NoteSummary) => void;
};

export function NoteCard({ note, location, actions, offline }: { note: NoteSummary; location?: string | null; actions: NoteActions; offline?: boolean }) {
  const now = useNow();
  const handwritten = note.note_type === "handwritten";
  const Icon = handwritten ? NotebookPen : FilePenLine;
  const detail = handwritten
    ? `${note.page_count || 1} ${note.page_count === 1 || !note.page_count ? "page" : "pages"}`
    : `${note.word_count} ${note.word_count === 1 ? "word" : "words"}`;

  return (
    <div className="group bg-card hover:border-primary/40 relative flex items-start gap-3 rounded-xl border p-3 transition-colors">
      <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", handwritten ? "bg-amber-500/12 text-amber-600 dark:text-amber-400" : "bg-primary/10 text-primary")}>
        <Icon className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <Link href={noteHref(note.id)} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
          <h3 className="truncate text-sm font-medium">{note.title}</h3>
        </Link>
        <p className="text-muted-foreground mt-0.5 truncate text-xs">
          {[location, detail, relativeTime(note.last_edited_at, now)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {note.is_favorite && <Star className="mt-1 size-4 shrink-0 fill-amber-400 text-amber-400" aria-label="Favourite" />}
      {!offline && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="relative z-10 -mr-1 shrink-0" aria-label={`Options for ${note.title}`}>
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {actions.onFavorite && (
              <DropdownMenuItem onSelect={() => actions.onFavorite!(note)}>
                <Star /> {note.is_favorite ? "Remove from favourites" : "Add to favourites"}
              </DropdownMenuItem>
            )}
            {actions.onMove && (
              <DropdownMenuItem onSelect={() => actions.onMove!(note)}>
                <FolderInput /> Move
              </DropdownMenuItem>
            )}
            {actions.onTrash && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => actions.onTrash!(note)}>
                  <Trash2 /> Move to recycle bin
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
