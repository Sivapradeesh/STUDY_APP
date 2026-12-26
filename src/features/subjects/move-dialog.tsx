"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Folder } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { listAllFolders } from "@/services/subjects";
import { childrenOf, descendantIds } from "./folder-utils";
import { useSubjects } from "./hooks";

export type MoveTarget = { subjectId: string; folderId: string | null };

export function useAllFolders(enabled = true) {
  const userId = useUserId();
  return useQuery({ queryKey: qk.allFolders, queryFn: () => listAllFolders(getSupabase(), userId), enabled });
}

/**
 * Picks a destination subject and folder. Used for moving folders, notes and
 * documents. `excludeFolderId` hides a folder and its subfolders (a folder
 * can't be moved into itself).
 */
export function MoveDialog({
  open,
  onOpenChange,
  title,
  initial,
  excludeFolderId,
  allowSubjectRoot = true,
  allowUnfiled = false,
  onMove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initial: MoveTarget | null;
  excludeFolderId?: string;
  allowSubjectRoot?: boolean;
  /** Offer "No subject" (for notes and documents). */
  allowUnfiled?: boolean;
  onMove: (target: MoveTarget | null) => Promise<unknown>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <MoveForm
            title={title}
            initial={initial}
            excludeFolderId={excludeFolderId}
            allowSubjectRoot={allowSubjectRoot}
            allowUnfiled={allowUnfiled}
            onMove={onMove}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const UNFILED = "__unfiled__";

function MoveForm({
  title,
  initial,
  excludeFolderId,
  allowSubjectRoot,
  allowUnfiled,
  onMove,
  onClose,
}: {
  title: string;
  initial: MoveTarget | null;
  excludeFolderId?: string;
  allowSubjectRoot: boolean;
  allowUnfiled: boolean;
  onMove: (target: MoveTarget | null) => Promise<unknown>;
  onClose: () => void;
}) {
  const { data: subjects = [] } = useSubjects();
  const { data: folders = [], isPending } = useAllFolders();
  const [subjectId, setSubjectId] = useState<string>(initial?.subjectId ?? (allowUnfiled ? UNFILED : (subjects[0]?.id ?? "")));
  const [folderId, setFolderId] = useState<string | null>(initial?.folderId ?? null);
  const [pending, setPending] = useState(false);

  const excluded = useMemo(
    () => (excludeFolderId ? descendantIds(folders, excludeFolderId) : new Set<string>()),
    [folders, excludeFolderId],
  );
  const subjectFolders = useMemo(
    () => folders.filter((f) => f.subject_id === subjectId && !excluded.has(f.id)),
    [folders, subjectId, excluded],
  );

  const rows: { id: string; name: string; depth: number }[] = [];
  function walk(parentId: string | null, depth: number) {
    for (const f of childrenOf(subjectFolders, parentId)) {
      rows.push({ id: f.id, name: f.name, depth });
      walk(f.id, depth + 1);
    }
  }
  walk(null, 0);

  const unfiled = subjectId === UNFILED;
  const canSubmit = unfiled || (subjectId && (allowSubjectRoot || folderId !== null));

  async function submit() {
    setPending(true);
    try {
      await onMove(unfiled ? null : { subjectId, folderId });
      onClose();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>Choose where it should go.</DialogDescription>
      </DialogHeader>
      <div className="my-4 space-y-3">
        <Select
          value={subjectId}
          onValueChange={(value) => {
            setSubjectId(value);
            setFolderId(null);
          }}
        >
          <SelectTrigger className="w-full" aria-label="Subject">
            <SelectValue placeholder="Choose a subject" />
          </SelectTrigger>
          <SelectContent>
            {allowUnfiled && <SelectItem value={UNFILED}>No subject</SelectItem>}
            {subjects
              .filter((s) => !s.is_archived || s.id === initial?.subjectId)
              .map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>

        {!unfiled && subjectId && (
          <ScrollArea className="h-64 rounded-xl border">
            {isPending ? (
              <div className="flex justify-center p-6">
                <Spinner />
              </div>
            ) : (
              <ul role="listbox" aria-label="Folder" className="p-1.5">
                {allowSubjectRoot && (
                  <FolderOption label="Top of subject" depth={0} selected={folderId === null} onSelect={() => setFolderId(null)} />
                )}
                {rows.map((row) => (
                  <FolderOption
                    key={row.id}
                    label={row.name}
                    depth={row.depth + (allowSubjectRoot ? 1 : 0)}
                    selected={folderId === row.id}
                    onSelect={() => setFolderId(row.id)}
                  />
                ))}
                {rows.length === 0 && !allowSubjectRoot && (
                  <li className="p-4 text-center text-sm text-muted-foreground">This subject has no folders.</li>
                )}
              </ul>
            )}
          </ScrollArea>
        )}
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={!canSubmit || pending}>
          {pending && <Spinner />} Move here
        </Button>
      </DialogFooter>
    </>
  );
}

function FolderOption({ label, depth, selected, onSelect }: { label: string; depth: number; selected: boolean; onSelect: () => void }) {
  return (
    <li role="option" aria-selected={selected}>
      <button
        type="button"
        onClick={onSelect}
        className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm", selected ? "bg-primary/10 text-primary" : "hover:bg-muted")}
        style={{ paddingLeft: 8 + depth * 16 }}
      >
        <Folder className="size-4 shrink-0" />
        <span className="truncate">{label}</span>
        {selected && <Check className="ml-auto size-4" />}
      </button>
    </li>
  );
}
