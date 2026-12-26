"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import {
  EllipsisVertical,
  Folder as FolderIcon,
  FolderInput,
  GripVertical,
  Lock,
  LockOpen,
  Palette,
  Pencil,
  Star,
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
import { subjectColor } from "@/config/subject-appearance";
import { cn } from "@/lib/utils";
import type { Folder } from "@/services/subjects";
import { dropId, folderHref } from "./folder-tree";

export type FolderActions = {
  onRename: (folder: Folder) => void;
  onColor: (folder: Folder) => void;
  onToggleFavorite: (folder: Folder) => void;
  onTogglePrivate: (folder: Folder) => void;
  onMove: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
};

export function FolderCard({
  folder,
  itemCount,
  actions,
}: {
  folder: Folder;
  itemCount: number;
  actions: FolderActions;
}) {
  const { attributes, listeners, setNodeRef: setDragRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: `folder:${folder.id}`,
    data: { type: "folder", folderId: folder.id, name: folder.name },
  });
  // The tree on the left registers dropId(folder.id); cards use their own id.
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `card:${dropId(folder.id)}`, data: { folderId: folder.id } });
  const tone = folder.color ? subjectColor(folder.color) : null;

  return (
    <div
      ref={(node) => {
        setDragRef(node);
        setDropRef(node);
      }}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl border bg-card px-3 py-3 shadow-soft transition",
        isDragging && "opacity-40",
        isOver && !isDragging && "border-primary bg-primary/5 ring-2 ring-primary/30",
      )}
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted", tone && cn(tone.soft, tone.text))}>
        <FolderIcon className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={folderHref(folder.subject_id, folder.id)}
          className="block truncate text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {folder.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {itemCount === 0 ? "Empty" : `${itemCount} ${itemCount === 1 ? "item" : "items"}`}
          {folder.is_private && " · Private"}
        </p>
      </div>
      <div className="relative z-10 flex items-center">
        {folder.is_favorite && <Star className="size-3.5 fill-amber-400 text-amber-400" aria-label="Favourite" />}
        {folder.is_private && <Lock className="ml-1 size-3.5 text-muted-foreground" aria-hidden />}
        <Button
          ref={setActivatorNodeRef}
          variant="ghost"
          size="icon-sm"
          className="cursor-grab touch-none text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing pointer-coarse:opacity-100"
          aria-label={`Drag ${folder.name} to move it`}
          {...attributes}
          {...listeners}
        >
          <GripVertical />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${folder.name}`}>
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onSelect={() => actions.onRename(folder)}>
              <Pencil /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onColor(folder)}>
              <Palette /> Change colour
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onToggleFavorite(folder)}>
              <Star /> {folder.is_favorite ? "Remove from favourites" : "Add to favourites"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onTogglePrivate(folder)}>
              {folder.is_private ? <LockOpen /> : <Lock />} {folder.is_private ? "Make not private" : "Make private"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onMove(folder)}>
              <FolderInput /> Move to…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(folder)}>
              <Trash2 /> Move to recycle bin
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
