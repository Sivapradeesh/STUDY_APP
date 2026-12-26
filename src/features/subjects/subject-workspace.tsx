"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  EllipsisVertical,
  Folder as FolderIcon,
  FolderPlus,
  Pencil,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ColorPicker } from "@/components/common/appearance-pickers";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { NameDialog } from "@/components/common/name-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config/features";
import { useUserId } from "@/features/auth/auth-provider";
import { FolderDocuments } from "@/features/documents/folder-documents";
import { FolderNotes } from "@/features/notes/folder-notes";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { cn } from "@/lib/utils";
import type { Folder, Subject } from "@/services/subjects";
import { canMoveInto, childrenOf, pathTo } from "./folder-utils";
import { FolderCard, type FolderActions } from "./folder-card";
import { dropId, folderHref, FolderTree } from "./folder-tree";
import { useCreateFolder, useFolders, useMoveFolder, useMoveToTrash, useSubject, useUpdateFolder, useUpdateSubject } from "./hooks";
import { MoveDialog } from "./move-dialog";
import { SubjectFormDialog } from "./subject-form-dialog";
import { SubjectIconBadge } from "./subject-icon";

type FolderSort = "manual" | "name" | "updated";

/** Pointer position decides the target; keyboard dragging falls back to overlap. */
const collisions: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : rectIntersection(args);
};

export function SubjectWorkspaceRoute() {
  const params = useParams<{ subjectId: string; folderId?: string }>();
  return <SubjectWorkspace subjectId={params.subjectId} folderId={params.folderId ?? null} />;
}

export function WorkspaceSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-2xl" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Skeleton className="hidden h-80 rounded-2xl lg:block" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SubjectWorkspace({ subjectId, folderId }: { subjectId: string; folderId: string | null }) {
  const { data: subject, isPending: subjectPending } = useSubject(subjectId);
  const { data: folders, isPending: foldersPending } = useFolders(subject ? subjectId : null);

  if (subjectPending || (subject && foldersPending)) return <WorkspaceSkeleton />;
  if (!subject) {
    return (
      <Empty className="py-24">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderIcon />
          </EmptyMedia>
          <EmptyTitle>Subject not found</EmptyTitle>
          <EmptyDescription>It may have been moved to the recycle bin.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href="/subjects">Back to subjects</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const folderList = folders ?? [];
  const current = folderId ? folderList.find((f) => f.id === folderId) ?? null : null;
  if (folderId && !current) {
    return (
      <Empty className="py-24">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderIcon />
          </EmptyMedia>
          <EmptyTitle>Folder not found</EmptyTitle>
          <EmptyDescription>It may have been moved or deleted.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href={folderHref(subjectId, null)}>Open {subject.name}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return <Workspace subject={subject} folders={folderList} current={current} />;
}

function Workspace({ subject, folders, current }: { subject: Subject; folders: Folder[]; current: Folder | null }) {
  const userId = useUserId();
  const router = useRouter();
  const createFolder = useCreateFolder();
  const updateFolder = useUpdateFolder();
  const moveFolder = useMoveFolder();
  const moveToTrash = useMoveToTrash();
  const updateSubject = useUpdateSubject();

  const [sort, setSort] = useState<FolderSort>("manual");
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renaming, setRenaming] = useState<Folder | null>(null);
  const [coloring, setColoring] = useState<Folder | null>(null);
  const [moving, setMoving] = useState<Folder | null>(null);
  const [trashingFolder, setTrashingFolder] = useState<Folder | null>(null);
  const [trashingSubject, setTrashingSubject] = useState(false);
  const [editingSubject, setEditingSubject] = useState(false);
  const [dragging, setDragging] = useState<{ name: string } | null>(null);
  useDocumentTitle(current ? current.name : subject.name);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const currentId = current?.id ?? null;
  const path = pathTo(folders, currentId);
  const children = useMemo(() => {
    const list = childrenOf(folders, currentId);
    if (sort === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (sort === "updated") return [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    return list;
  }, [folders, currentId, sort]);
  const countInside = (id: string) => folders.filter((f) => f.parent_id === id).length;

  const folderActions: FolderActions = {
    onRename: setRenaming,
    onColor: setColoring,
    onToggleFavorite: (f) => updateFolder.mutate({ id: f.id, subjectId: f.subject_id, patch: { is_favorite: !f.is_favorite } }),
    onTogglePrivate: (f) => {
      updateFolder.mutate({ id: f.id, subjectId: f.subject_id, patch: { is_private: !f.is_private } });
      toast.success(f.is_private ? "Folder is no longer private" : "Folder is private: its contents are left out of search and the dashboard");
    },
    onMove: setMoving,
    onDelete: setTrashingFolder,
  };

  function onDragStart(event: DragStartEvent) {
    setDragging({ name: String(event.active.data.current?.name ?? "") });
  }

  function onDragEnd(event: DragEndEvent) {
    setDragging(null);
    const source = event.active.data.current as { type?: string; folderId?: string } | undefined;
    const target = event.over?.data.current as { folderId: string | null } | undefined;
    if (!source?.folderId || !target || source.type !== "folder") return;
    const folder = folders.find((f) => f.id === source.folderId);
    if (!folder || target.folderId === folder.id || target.folderId === folder.parent_id) return;
    if (!canMoveInto(folders, folder.id, target.folderId)) {
      toast.error("A folder can't be moved into one of its own subfolders.");
      return;
    }
    moveFolder.mutate(
      { id: folder.id, fromSubjectId: subject.id, target: { subjectId: subject.id, parentId: target.folderId } },
      { onSuccess: () => toast.success(`Moved “${folder.name}”`) },
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={collisions} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <SubjectIconBadge icon={subject.icon} color={subject.color} size="lg" />
          <div className="min-w-0">
            <Breadcrumbs subject={subject} path={path} />
            <h1 className="mt-0.5 truncate text-2xl font-semibold tracking-tight">{current ? current.name : subject.name}</h1>
            {!current && (subject.code || subject.description) && (
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                {[subject.code, subject.description].filter(Boolean).join(" · ")}
              </p>
            )}
            {subject.is_archived && <p className="mt-1 text-xs font-medium text-warning">Archived</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {features.ai && (
            <Button variant="outline" asChild>
              <Link href={`/ai?subjectId=${subject.id}${currentId ? `&folderId=${currentId}` : ""}`}>
                <Sparkles /> <span className="hidden sm:inline">Ask AI</span>
              </Link>
            </Button>
          )}
          <Button onClick={() => setNewFolderOpen(true)}>
            <FolderPlus /> New folder
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Subject actions">
                <EllipsisVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => setEditingSubject(true)}>
                <Pencil /> Edit subject
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => updateSubject.mutate({ id: subject.id, patch: { is_favorite: !subject.is_favorite } })}>
                <Star /> {subject.is_favorite ? "Remove from favourites" : "Add to favourites"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  updateSubject.mutate({
                    id: subject.id,
                    patch: { is_archived: !subject.is_archived, archived_at: subject.is_archived ? null : new Date().toISOString() },
                  })
                }
              >
                {subject.is_archived ? <ArchiveRestore /> : <Archive />} {subject.is_archived ? "Unarchive" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setTrashingSubject(true)}>
                <Trash2 /> Move subject to recycle bin
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-20 max-h-[calc(100svh-6rem)] overflow-y-auto rounded-2xl border bg-card p-2 scrollbar-thin">
            <FolderTree subjectId={subject.id} subjectName={subject.name} folders={folders} activeId={currentId} />
          </div>
        </aside>

        <div className="min-w-0 space-y-8">
          <section aria-labelledby="folders-heading">
            <div className="mb-3 flex items-center gap-2">
              <h2 id="folders-heading" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                Folders
              </h2>
              <span className="tabular text-xs text-muted-foreground">{children.length}</span>
              {children.length > 1 && (
                <Select value={sort} onValueChange={(v) => setSort(v as FolderSort)}>
                  <SelectTrigger size="sm" className="ml-auto w-40" aria-label="Sort folders">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Default order</SelectItem>
                    <SelectItem value="name">Name</SelectItem>
                    <SelectItem value="updated">Last modified</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            {children.length === 0 ? (
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-6 text-sm text-muted-foreground transition-colors hover:bg-muted/50"
              >
                <FolderPlus className="size-4" />
                {current ? "Add a subfolder" : "Add a folder, e.g. “Unit 1”"}
              </button>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {children.map((folder) => (
                  <FolderCard key={folder.id} folder={folder} itemCount={countInside(folder.id)} actions={folderActions} />
                ))}
              </div>
            )}
            {children.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">Tip: drag a folder by its handle onto another folder, the folder list or the path above to move it.</p>
            )}
          </section>

          {features.notes && <FolderNotes subjectId={subject.id} folderId={currentId} />}
          {features.documents && <FolderDocuments subjectId={subject.id} folderId={currentId} />}
        </div>
      </div>

      <DragOverlay>
        {dragging ? (
          <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm font-medium shadow-lift">
            <FolderIcon className="size-4 text-primary" /> {dragging.name}
          </div>
        ) : null}
      </DragOverlay>

      <NameDialog
        open={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        title={current ? `New folder in ${current.name}` : `New folder in ${subject.name}`}
        placeholder="e.g. Unit 1"
        submitLabel="Create folder"
        onSubmit={async (name) => {
          const folder = await createFolder.mutateAsync({
            user_id: userId,
            subject_id: subject.id,
            parent_id: currentId,
            name,
            position: children.length,
          });
          toast.success(`Folder “${folder.name}” created`);
        }}
      />

      <NameDialog
        open={renaming !== null}
        onOpenChange={(open) => !open && setRenaming(null)}
        title="Rename folder"
        initialValue={renaming?.name ?? ""}
        submitLabel="Rename"
        onSubmit={async (name) => {
          if (renaming) await updateFolder.mutateAsync({ id: renaming.id, subjectId: renaming.subject_id, patch: { name } });
        }}
      />

      <Dialog open={coloring !== null} onOpenChange={(open) => !open && setColoring(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Folder colour</DialogTitle>
            <DialogDescription>{coloring?.name}</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <ColorPicker
              allowNone
              value={coloring?.color ?? null}
              onChange={(color) => {
                if (coloring) updateFolder.mutate({ id: coloring.id, subjectId: coloring.subject_id, patch: { color } });
                setColoring(null);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      <MoveDialog
        open={moving !== null}
        onOpenChange={(open) => !open && setMoving(null)}
        title={`Move “${moving?.name ?? ""}”`}
        initial={moving ? { subjectId: moving.subject_id, folderId: moving.parent_id } : null}
        excludeFolderId={moving?.id}
        onMove={async (target) => {
          if (!moving || !target) return;
          await moveFolder.mutateAsync({
            id: moving.id,
            fromSubjectId: moving.subject_id,
            target: { subjectId: target.subjectId, parentId: target.folderId },
          });
          toast.success(`Moved “${moving.name}”`);
        }}
      />

      <ConfirmDialog
        open={trashingFolder !== null}
        onOpenChange={(open) => !open && setTrashingFolder(null)}
        title={`Move “${trashingFolder?.name}” to the recycle bin?`}
        description="Everything inside it goes too. You can restore it from the recycle bin for 30 days."
        confirmLabel="Move to recycle bin"
        destructive
        onConfirm={async () => {
          if (!trashingFolder) return;
          await moveToTrash.mutateAsync({ type: "folder", id: trashingFolder.id, name: trashingFolder.name });
          if (trashingFolder.id === currentId || path.some((p) => p.id === trashingFolder.id)) {
            router.push(folderHref(subject.id, trashingFolder.parent_id));
          }
        }}
      />

      <ConfirmDialog
        open={trashingSubject}
        onOpenChange={setTrashingSubject}
        title={`Move “${subject.name}” to the recycle bin?`}
        description="Its folders, notes and files go with it. You can restore everything from the recycle bin for 30 days."
        confirmLabel="Move to recycle bin"
        destructive
        onConfirm={async () => {
          await moveToTrash.mutateAsync({ type: "subject", id: subject.id, name: subject.name });
          router.push("/subjects");
        }}
      />

      <SubjectFormDialog open={editingSubject} onOpenChange={setEditingSubject} subject={subject} />
    </DndContext>
  );
}

function Crumb({ folderId, href, children }: { folderId: string | null; href: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `crumb:${dropId(folderId)}`, data: { folderId } });
  return (
    <Link ref={setNodeRef} href={href} className={cn("truncate rounded px-1 hover:text-foreground", isOver && "bg-primary/15 text-primary")}>
      {children}
    </Link>
  );
}

function Breadcrumbs({ subject, path }: { subject: Subject; path: Folder[] }) {
  const ancestors = path.slice(0, -1);
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-0.5 text-sm text-muted-foreground">
      <Link href="/subjects" className="rounded px-1 hover:text-foreground">
        Subjects
      </Link>
      <ChevronRight className="size-3.5 shrink-0" />
      {path.length === 0 ? (
        <span className="truncate px-1">{subject.name}</span>
      ) : (
        <Crumb folderId={null} href={folderHref(subject.id, null)}>
          {subject.name}
        </Crumb>
      )}
      {ancestors.map((folder) => (
        <span key={folder.id} className="flex min-w-0 items-center gap-0.5">
          <ChevronRight className="size-3.5 shrink-0" />
          <Crumb folderId={folder.id} href={folderHref(subject.id, folder.id)}>
            {folder.name}
          </Crumb>
        </span>
      ))}
    </nav>
  );
}
