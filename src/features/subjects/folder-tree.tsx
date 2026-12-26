"use client";

import { useDroppable } from "@dnd-kit/core";
import { ChevronRight, Folder, FolderOpen, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { subjectColor } from "@/config/subject-appearance";
import { cn } from "@/lib/utils";
import type { Folder as FolderRow } from "@/services/subjects";
import { childrenOf, pathTo } from "./folder-utils";

export function folderHref(subjectId: string, folderId: string | null) {
  return folderId ? `/subjects/${subjectId}/folders/${folderId}` : `/subjects/${subjectId}`;
}

/** Drop target id format shared by the tree, breadcrumbs and folder cards. */
export function dropId(folderId: string | null) {
  return `folder-drop:${folderId ?? "root"}`;
}

function TreeNode({
  folder,
  folders,
  subjectId,
  activeId,
  depth,
  expanded,
  toggle,
}: {
  folder: FolderRow;
  folders: FolderRow[];
  subjectId: string;
  activeId: string | null;
  depth: number;
  expanded: Set<string>;
  toggle: (id: string) => void;
}) {
  const children = childrenOf(folders, folder.id);
  const isOpen = expanded.has(folder.id);
  const active = folder.id === activeId;
  const { setNodeRef, isOver } = useDroppable({ id: dropId(folder.id), data: { folderId: folder.id } });
  const tone = folder.color ? subjectColor(folder.color) : null;

  return (
    <li role="treeitem" aria-expanded={children.length ? isOpen : undefined} aria-selected={active}>
      <div
        ref={setNodeRef}
        className={cn(
          "group flex items-center rounded-lg pr-1 text-sm transition-colors",
          active ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted",
          isOver && "bg-primary/15 ring-2 ring-primary/40",
        )}
        style={{ paddingLeft: depth * 14 }}
      >
        <button
          type="button"
          onClick={() => toggle(folder.id)}
          className={cn("flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground", !children.length && "invisible")}
          aria-label={isOpen ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
          tabIndex={-1}
        >
          <ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
        </button>
        <Link href={folderHref(subjectId, folder.id)} className="flex min-w-0 flex-1 items-center gap-2 py-1.5">
          {active || isOpen ? (
            <FolderOpen className={cn("size-4 shrink-0", tone?.text)} />
          ) : (
            <Folder className={cn("size-4 shrink-0", tone?.text)} />
          )}
          <span className="truncate">{folder.name}</span>
          {folder.is_private && <Lock className="ml-auto size-3 shrink-0 text-muted-foreground" aria-label="Private" />}
        </Link>
      </div>
      {isOpen && children.length > 0 && (
        <ul role="group">
          {children.map((child) => (
            <TreeNode
              key={child.id}
              folder={child}
              folders={folders}
              subjectId={subjectId}
              activeId={activeId}
              depth={depth + 1}
              expanded={expanded}
              toggle={toggle}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function FolderTree({
  subjectId,
  subjectName,
  folders,
  activeId,
}: {
  subjectId: string;
  subjectName: string;
  folders: FolderRow[];
  activeId: string | null;
}) {
  // Folders on the way to the open folder start expanded; the rest follow the user's clicks.
  const [toggled, setToggled] = useState<Map<string, boolean>>(new Map());
  const autoOpen = new Set(pathTo(folders, activeId).map((f) => f.id));
  const expanded = new Set(
    folders.filter((f) => toggled.get(f.id) ?? autoOpen.has(f.id)).map((f) => f.id),
  );
  const { setNodeRef, isOver } = useDroppable({ id: dropId(null), data: { folderId: null } });

  function toggle(id: string) {
    setToggled((prev) => new Map(prev).set(id, !expanded.has(id)));
  }

  const roots = childrenOf(folders, null);

  return (
    <nav aria-label="Folders">
      <div
        ref={setNodeRef}
        className={cn(
          "mb-1 flex items-center rounded-lg text-sm transition-colors",
          activeId === null ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted",
          isOver && "bg-primary/15 ring-2 ring-primary/40",
        )}
      >
        <Link href={folderHref(subjectId, null)} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5">
          <Folder className="size-4 shrink-0" />
          <span className="truncate">{subjectName}</span>
        </Link>
      </div>
      {roots.length === 0 ? (
        <p className="px-2 py-3 text-xs text-muted-foreground">No folders yet.</p>
      ) : (
        <ul role="tree" aria-label={`${subjectName} folders`}>
          {roots.map((folder) => (
            <TreeNode
              key={folder.id}
              folder={folder}
              folders={folders}
              subjectId={subjectId}
              activeId={activeId}
              depth={0}
              expanded={expanded}
              toggle={toggle}
            />
          ))}
        </ul>
      )}
    </nav>
  );
}
