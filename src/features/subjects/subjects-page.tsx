"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ChevronDown, EllipsisVertical, FolderPlus, LibraryBig, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { NameDialog } from "@/components/common/name-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { Subject, SubjectGroup, SubjectSummary } from "@/services/subjects";
import {
  useCreateSubjectGroup,
  useDeleteSubjectGroup,
  useMoveToTrash,
  useReorderSubjects,
  useSubjectGroups,
  useSubjects,
  useSubjectSummaries,
  useUpdateSubject,
  useUpdateSubjectGroup,
} from "./hooks";
import { SortableSubjectCard, SubjectCard, type SubjectCardActions } from "./subject-card";
import { SubjectFormDialog } from "./subject-form-dialog";

type Filter = "active" | "favorites" | "archived";
type Sort = "manual" | "name" | "recent" | "newest";
const UNGROUPED = "ungrouped";

function containerOf(subject: Subject) {
  return subject.group_id ?? UNGROUPED;
}

export function SubjectsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: subjects, isPending } = useSubjects();
  const { data: groups = [] } = useSubjectGroups();
  const { data: summaries = [] } = useSubjectSummaries();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [sort, setSort] = useState<Sort>("manual");
  const [editing, setEditing] = useState<Subject | null>(null);
  const [createOpen, setCreateOpen] = useState(() => searchParams.get("new") === "subject");
  const [createGroupId, setCreateGroupId] = useState<string | null>(null);
  const [groupDialog, setGroupDialog] = useState<{ mode: "create" } | { mode: "rename"; group: SubjectGroup } | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<SubjectGroup | null>(null);
  const [trashing, setTrashing] = useState<Subject | null>(null);

  const updateSubject = useUpdateSubject();
  const moveToTrash = useMoveToTrash();
  const createGroup = useCreateSubjectGroup();
  const updateGroup = useUpdateSubjectGroup();
  const deleteGroup = useDeleteSubjectGroup();

  // Opened from a quick action (?new=subject): show the dialog, then tidy the URL.
  useEffect(() => {
    if (searchParams.get("new")) router.replace("/subjects", { scroll: false });
  }, [searchParams, router]);

  const summaryById = useMemo(() => new Map(summaries.map((s) => [s.subject_id, s])), [summaries]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = (subjects ?? []).filter((s) => {
      if (filter === "archived") return s.is_archived;
      if (s.is_archived) return false;
      if (filter === "favorites") return s.is_favorite;
      return true;
    });
    if (q) list = list.filter((s) => `${s.name} ${s.code ?? ""} ${s.description ?? ""}`.toLowerCase().includes(q));
    const sorted = [...list];
    if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (sort === "newest") sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (sort === "recent") {
      const at = (s: Subject) => summaryById.get(s.id)?.last_activity_at ?? s.updated_at;
      sorted.sort((a, b) => at(b).localeCompare(at(a)));
    }
    if (sort === "manual") sorted.sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
    return sorted;
  }, [subjects, filter, query, sort, summaryById]);

  const actions: SubjectCardActions = {
    onEdit: setEditing,
    onToggleFavorite: (s) => updateSubject.mutate({ id: s.id, patch: { is_favorite: !s.is_favorite } }),
    onToggleArchive: (s) =>
      updateSubject.mutate({
        id: s.id,
        patch: { is_archived: !s.is_archived, archived_at: s.is_archived ? null : new Date().toISOString() },
      }),
    onDelete: setTrashing,
  };

  const dndEnabled = sort === "manual" && filter === "active" && query.trim() === "";
  const total = (subjects ?? []).filter((s) => !s.is_archived).length;

  return (
    <div>
      <PageHeader
        title="My Subjects"
        description={subjects ? `${total} active ${total === 1 ? "subject" : "subjects"}` : " "}
        actions={
          <>
            <Button variant="outline" onClick={() => setGroupDialog({ mode: "create" })}>
              <FolderPlus /> New group
            </Button>
            <Button
              onClick={() => {
                setCreateGroupId(null);
                setCreateOpen(true);
              }}
            >
              <Plus /> New subject
            </Button>
          </>
        }
      />

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:max-w-xs md:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter subjects"
            className="pl-9"
            aria-label="Filter subjects"
          />
        </div>
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="favorites">Favourites</TabsTrigger>
            <TabsTrigger value="archived">Archived</TabsTrigger>
          </TabsList>
        </Tabs>
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger className="md:ml-auto md:w-48" aria-label="Sort subjects">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="manual">Manual order</SelectItem>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="recent">Recently active</SelectItem>
            <SelectItem value="newest">Newest first</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : (subjects ?? []).length === 0 ? (
        <Empty className="rounded-3xl border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LibraryBig />
            </EmptyMedia>
            <EmptyTitle>Create your first subject</EmptyTitle>
            <EmptyDescription>
              Group subjects by semester, then add folders inside each one — for example
              <span className="font-medium text-foreground"> MCA Semester 4 → Cloud Computing → Unit 1</span>.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button onClick={() => setCreateOpen(true)}>
              <Plus /> New subject
            </Button>
            <Button variant="outline" onClick={() => setGroupDialog({ mode: "create" })}>
              <FolderPlus /> New group
            </Button>
          </EmptyContent>
        </Empty>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed py-12 text-center text-sm text-muted-foreground">
          {query ? `No subjects match “${query}”.` : filter === "archived" ? "No archived subjects." : "No favourite subjects yet."}
        </p>
      ) : (
        <GroupedSubjects
          subjects={visible}
          groups={groups}
          summaryById={summaryById}
          actions={actions}
          dndEnabled={dndEnabled}
          showEmptyGroups={filter === "active" && !query}
          onAddToGroup={(groupId) => {
            setCreateGroupId(groupId);
            setCreateOpen(true);
          }}
          onRenameGroup={(group) => setGroupDialog({ mode: "rename", group })}
          onDeleteGroup={setDeletingGroup}
          onToggleCollapse={(group) => updateGroup.mutate({ id: group.id, patch: { is_collapsed: !group.is_collapsed } })}
        />
      )}

      <SubjectFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        subject={editing}
        defaultGroupId={createGroupId}
        onSaved={(saved) => {
          if (!editing) router.push(`/subjects/${saved.id}`);
        }}
      />

      <NameDialog
        open={groupDialog !== null}
        onOpenChange={(open) => !open && setGroupDialog(null)}
        title={groupDialog?.mode === "rename" ? "Rename group" : "New group"}
        description={groupDialog?.mode === "rename" ? undefined : "Use groups for semesters, years or programmes."}
        placeholder="e.g. MCA Semester 4"
        initialValue={groupDialog?.mode === "rename" ? groupDialog.group.name : ""}
        submitLabel={groupDialog?.mode === "rename" ? "Rename" : "Create group"}
        onSubmit={async (name) => {
          if (groupDialog?.mode === "rename") await updateGroup.mutateAsync({ id: groupDialog.group.id, patch: { name } });
          else await createGroup.mutateAsync({ name, position: groups.length });
        }}
      />

      <ConfirmDialog
        open={deletingGroup !== null}
        onOpenChange={(open) => !open && setDeletingGroup(null)}
        title={`Delete the group “${deletingGroup?.name}”?`}
        description="The subjects in it are kept and moved to Ungrouped."
        confirmLabel="Delete group"
        destructive
        onConfirm={() => deletingGroup && deleteGroup.mutateAsync(deletingGroup.id)}
      />

      <ConfirmDialog
        open={trashing !== null}
        onOpenChange={(open) => !open && setTrashing(null)}
        title={`Move “${trashing?.name}” to the recycle bin?`}
        description="Its folders, notes and files go with it. You can restore everything from the recycle bin for 30 days."
        confirmLabel="Move to recycle bin"
        destructive
        onConfirm={() => trashing && moveToTrash.mutateAsync({ type: "subject", id: trashing.id, name: trashing.name })}
      />
    </div>
  );
}

function GroupedSubjects({
  subjects,
  groups,
  summaryById,
  actions,
  dndEnabled,
  showEmptyGroups,
  onAddToGroup,
  onRenameGroup,
  onDeleteGroup,
  onToggleCollapse,
}: {
  subjects: Subject[];
  groups: SubjectGroup[];
  summaryById: Map<string, SubjectSummary>;
  actions: SubjectCardActions;
  dndEnabled: boolean;
  showEmptyGroups: boolean;
  onAddToGroup: (groupId: string | null) => void;
  onRenameGroup: (group: SubjectGroup) => void;
  onDeleteGroup: (group: SubjectGroup) => void;
  onToggleCollapse: (group: SubjectGroup) => void;
}) {
  const reorder = useReorderSubjects();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const baseColumns = useMemo(() => {
    const columns: Record<string, string[]> = { [UNGROUPED]: [] };
    for (const g of groups) columns[g.id] = [];
    for (const s of subjects) (columns[containerOf(s)] ??= []).push(s.id);
    return columns;
  }, [subjects, groups]);

  const [dragColumns, setDragColumns] = useState<Record<string, string[]> | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = dragColumns ?? baseColumns;
  const byId = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  function findContainer(id: string, cols: Record<string, string[]>) {
    if (id in cols) return id;
    return Object.keys(cols).find((key) => cols[key].includes(id));
  }

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
    setDragColumns(baseColumns);
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    setDragColumns((prev) => {
      const cols = prev ?? baseColumns;
      const from = findContainer(String(active.id), cols);
      const to = findContainer(String(over.id), cols);
      if (!from || !to || from === to) return cols;
      const overIndex = cols[to].indexOf(String(over.id));
      const insertAt = overIndex >= 0 ? overIndex : cols[to].length;
      return {
        ...cols,
        [from]: cols[from].filter((id) => id !== active.id),
        [to]: [...cols[to].slice(0, insertAt), String(active.id), ...cols[to].slice(insertAt)],
      };
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const cols = dragColumns ?? baseColumns;
    setActiveId(null);
    setDragColumns(null);
    if (!over) return;
    const container = findContainer(String(active.id), cols);
    const overContainer = findContainer(String(over.id), cols);
    if (!container || container !== overContainer) return;
    const list = cols[container];
    const from = list.indexOf(String(active.id));
    const to = over.id in cols ? list.length - 1 : list.indexOf(String(over.id));
    const next = [...list];
    if (from !== to && to >= 0) {
      next.splice(from, 1);
      next.splice(to, 0, String(active.id));
    }
    const original = byId.get(String(active.id));
    const originalContainer = original ? containerOf(original) : container;
    const changes = [{ groupId: container === UNGROUPED ? null : container, ids: next }];
    if (originalContainer !== container) {
      changes.push({
        groupId: originalContainer === UNGROUPED ? null : originalContainer,
        ids: cols[originalContainer] ?? [],
      });
    }
    const unchanged = originalContainer === container && next.every((id, i) => id === baseColumns[container][i]);
    if (!unchanged) reorder.mutate(changes);
  }

  const sections: { id: string; group: SubjectGroup | null }[] = [
    ...groups.map((g) => ({ id: g.id, group: g })),
    { id: UNGROUPED, group: null },
  ];

  const content = (
    <div className="space-y-8">
      {sections.map(({ id, group }) => {
        const ids = columns[id] ?? [];
        if (ids.length === 0 && (!showEmptyGroups || (!group && groups.length === 0))) return null;
        if (ids.length === 0 && !group && !dndEnabled) return null;
        const collapsed = group?.is_collapsed ?? false;
        return (
          <section key={id} aria-labelledby={`group-${id}`}>
            <div className="mb-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => group && onToggleCollapse(group)}
                disabled={!group}
                className="flex min-w-0 items-center gap-1.5 rounded-md text-left disabled:cursor-default"
                aria-expanded={!collapsed}
              >
                {group && <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", collapsed && "-rotate-90")} />}
                <h2 id={`group-${id}`} className="truncate text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                  {group?.name ?? (groups.length ? "Ungrouped" : "Subjects")}
                </h2>
              </button>
              <span className="tabular text-xs text-muted-foreground">{ids.length}</span>
              <div className="ml-auto flex items-center">
                <Button variant="ghost" size="sm" onClick={() => onAddToGroup(group?.id ?? null)}>
                  <Plus /> Add
                </Button>
                {group && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${group.name}`}>
                        <EllipsisVertical />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onRenameGroup(group)}>
                        <Pencil /> Rename group
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => onDeleteGroup(group)}>
                        <Trash2 /> Delete group
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
            {!collapsed && (
              <GroupGrid id={id} ids={ids} dndEnabled={dndEnabled}>
                {ids.map((subjectId) => {
                  const subject = byId.get(subjectId);
                  if (!subject) return null;
                  return dndEnabled ? (
                    <SortableSubjectCard key={subjectId} subject={subject} summary={summaryById.get(subjectId)} actions={actions} />
                  ) : (
                    <SubjectCard key={subjectId} subject={subject} summary={summaryById.get(subjectId)} actions={actions} />
                  );
                })}
              </GroupGrid>
            )}
          </section>
        );
      })}
    </div>
  );

  if (!dndEnabled) return content;

  const active = activeId ? byId.get(activeId) : null;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setDragColumns(null);
      }}
    >
      {content}
      <DragOverlay>{active ? <SubjectCard subject={active} summary={summaryById.get(active.id)} actions={actions} dragging /> : null}</DragOverlay>
    </DndContext>
  );
}

function GroupGrid({ id, ids, dndEnabled, children }: { id: string; ids: string[]; dndEnabled: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !dndEnabled });
  const grid = (
    <div
      ref={setNodeRef}
      className={cn(
        "grid min-h-16 gap-4 rounded-2xl transition-colors sm:grid-cols-2 xl:grid-cols-3",
        ids.length === 0 && "border border-dashed p-4",
        isOver && "bg-primary/5",
      )}
    >
      {ids.length === 0 ? (
        <p className="col-span-full self-center text-center text-sm text-muted-foreground">
          {dndEnabled ? "Drag subjects here, or add a new one." : "No subjects in this group yet."}
        </p>
      ) : (
        children
      )}
    </div>
  );
  if (!dndEnabled) return grid;
  return (
    <SortableContext id={id} items={ids} strategy={rectSortingStrategy}>
      {grid}
    </SortableContext>
  );
}
