"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Archive,
  ArchiveRestore,
  EllipsisVertical,
  FileText,
  Folder,
  GripVertical,
  Layers,
  NotebookPen,
  Pencil,
  Star,
  Timer,
  Trash2,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { features } from "@/config/features";
import { subjectColor } from "@/config/subject-appearance";
import { formatDuration } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import type { Subject, SubjectSummary } from "@/services/subjects";
import { SubjectIconBadge } from "./subject-icon";

export type SubjectCardActions = {
  onEdit: (subject: Subject) => void;
  onToggleFavorite: (subject: Subject) => void;
  onToggleArchive: (subject: Subject) => void;
  onDelete: (subject: Subject) => void;
};

function Stat({ icon: Icon, value, label }: { icon: typeof Folder; value: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1" title={label}>
      <Icon className="size-3.5" aria-hidden />
      <span className="tabular">{value}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function SubjectCard({
  subject,
  summary,
  actions,
  dragHandle,
  dragging,
}: {
  subject: Subject;
  summary?: SubjectSummary;
  actions: SubjectCardActions;
  dragHandle?: React.ReactNode;
  dragging?: boolean;
}) {
  const tone = subjectColor(subject.color);

  return (
    <div
      className={cn(
        "group relative flex h-full flex-col rounded-2xl border bg-card p-4 shadow-soft transition-shadow hover:shadow-lift",
        subject.is_archived && "opacity-70",
        dragging && "shadow-lift ring-2 ring-primary/40",
      )}
    >
      <span className={cn("absolute inset-x-4 top-0 h-0.5 rounded-b-full", tone.swatch)} aria-hidden />
      <div className="flex items-start gap-3">
        <SubjectIconBadge icon={subject.icon} color={subject.color} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/subjects/${subject.id}`}
            className="line-clamp-2 font-semibold leading-snug outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
          >
            {subject.name}
          </Link>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {[subject.code, subject.is_archived ? "Archived" : null].filter(Boolean).join(" · ") || "\u00a0"}
          </p>
        </div>
        <div className="relative z-10 flex items-center">
          {subject.is_favorite && <Star className="size-4 fill-amber-400 text-amber-400" aria-label="Favourite" />}
          {dragHandle}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${subject.name}`}>
                <EllipsisVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => actions.onEdit(subject)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.onToggleFavorite(subject)}>
                <Star /> {subject.is_favorite ? "Remove from favourites" : "Add to favourites"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.onToggleArchive(subject)}>
                {subject.is_archived ? <ArchiveRestore /> : <Archive />} {subject.is_archived ? "Unarchive" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(subject)}>
                <Trash2 /> Move to recycle bin
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-xs text-muted-foreground">
        <Stat icon={Folder} value={summary?.folder_count ?? 0} label="folders" />
        {features.notes && <Stat icon={NotebookPen} value={summary?.note_count ?? 0} label="notes" />}
        {features.documents && <Stat icon={FileText} value={summary?.document_count ?? 0} label="documents" />}
        {features.flashcards && <Stat icon={Layers} value={summary?.deck_count ?? 0} label="flashcard decks" />}
        {features.focus && (
          <span className="ml-auto inline-flex items-center gap-1" title="Focus time in the last 7 days">
            <Timer className="size-3.5" aria-hidden />
            {formatDuration(summary?.focus_seconds ?? 0)}
            <span className="sr-only">focus time this week</span>
          </span>
        )}
      </div>
    </div>
  );
}

/** A card that can be dragged to reorder or move between groups. */
export function SortableSubjectCard(props: { subject: Subject; summary?: SubjectSummary; actions: SubjectCardActions }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props.subject.id,
    data: { type: "subject", groupId: props.subject.group_id },
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("h-full", isDragging && "z-20 opacity-60")}
    >
      <SubjectCard
        {...props}
        dragging={isDragging}
        dragHandle={
          <Button
            ref={setActivatorNodeRef}
            variant="ghost"
            size="icon-sm"
            className="cursor-grab touch-none text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing pointer-coarse:opacity-100"
            aria-label={`Drag to reorder ${props.subject.name}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical />
          </Button>
        }
      />
    </div>
  );
}
