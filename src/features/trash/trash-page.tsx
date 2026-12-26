"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, FileText, Folder, Layers, NotebookPen, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserId } from "@/features/auth/auth-provider";
import { useNow } from "@/hooks/use-now";
import { qk } from "@/lib/query-keys";
import { drainDeletionQueue } from "@/lib/storage/cleanup";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { useTimeZone } from "@/hooks/use-profile";
import { dayKey, formatDayKey } from "@/lib/utilities/dates";
import { pluralize } from "@/lib/utilities/format";
import { emptyTrash, listTrash, purgeBatch, restoreBatch, TRASH_RETENTION_DAYS, type TrashBatch } from "@/services/trash";

const TYPE: Record<string, { label: string; icon: typeof Folder }> = {
  subject: { label: "Subject", icon: BookOpen },
  folder: { label: "Folder", icon: Folder },
  note: { label: "Note", icon: NotebookPen },
  document: { label: "Document", icon: FileText },
  flashcard_deck: { label: "Flashcard deck", icon: Layers },
};

const DAY = 86_400_000;

function useInvalidateWorkspace() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [qk.trash, qk.subjects, ["folders"], qk.notes, qk.documents, qk.decks, qk.storageUsage]) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export function TrashPage() {
  const userId = useUserId();
  const now = useNow("minute");
  const zone = useTimeZone();
  const invalidate = useInvalidateWorkspace();
  const [toPurge, setToPurge] = useState<TrashBatch | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const trash = useQuery({ queryKey: qk.trash, queryFn: () => listTrash(getSupabase(), userId) });

  const restore = useMutation({
    mutationFn: (batch: TrashBatch) => restoreBatch(getSupabase(), batch.id),
    onSuccess: (result, batch) => {
      invalidate();
      const where = result.moved ? " Its original folder is still in the recycle bin, so it was put back one level up." : "";
      const renamed = result.renamed_to ? ` Restored as “${result.renamed_to}” because the name was taken.` : "";
      toast.success(`Restored “${batch.item_name}”.`, { description: (renamed + where).trim() || undefined });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const afterDelete = async () => {
    invalidate();
    await drainDeletionQueue(getSupabase());
  };

  const items = trash.data ?? [];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader
        title="Recycle bin"
        description={`Deleted items stay here for ${TRASH_RETENTION_DAYS} days, then they're removed for good.`}
        actions={
          items.length > 0 && (
            <Button variant="outline" onClick={() => setConfirmEmpty(true)}>
              <Trash2 /> Empty recycle bin
            </Button>
          )
        }
      />

      {trash.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : trash.isError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          The recycle bin couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => trash.refetch()}>
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trash2 />
            </EmptyMedia>
            <EmptyTitle>The recycle bin is empty</EmptyTitle>
            <EmptyDescription>Subjects, folders, notes and files you delete will appear here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-2xl border bg-card shadow-soft">
          {items.map((batch) => {
            const type = TYPE[batch.item_type] ?? { label: "Item", icon: FileText };
            const Icon = type.icon;
            const deleted = Date.parse(batch.created_at);
            const daysLeft = now ? Math.max(0, Math.ceil((deleted + TRASH_RETENTION_DAYS * DAY - now) / DAY)) : null;
            const inside = batch.item_count > 1 ? ` · ${pluralize(batch.item_count - 1, "item")} inside` : "";
            return (
              <li key={batch.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{batch.item_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {type.label}
                    {inside} · deleted {formatDayKey(dayKey(deleted, zone))}
                    {daysLeft !== null && ` · removed for good in ${pluralize(daysLeft, "day")}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => restore.mutate(batch)}
                    disabled={restore.isPending && restore.variables?.id === batch.id}
                  >
                    <RotateCcw /> Restore
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setToPurge(batch)} aria-label={`Delete ${batch.item_name} forever`}>
                    <Trash2 /> Delete forever
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={toPurge !== null}
        onOpenChange={(open) => !open && setToPurge(null)}
        title={`Delete “${toPurge?.item_name ?? ""}” forever?`}
        description="It and everything inside it will be permanently deleted, including any files. This can't be undone."
        confirmLabel="Delete forever"
        destructive
        onConfirm={async () => {
          if (!toPurge) return;
          try {
            await purgeBatch(getSupabase(), toPurge.id);
            toast.success(`“${toPurge.item_name}” was deleted forever.`);
            setToPurge(null);
            await afterDelete();
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
      <ConfirmDialog
        open={confirmEmpty}
        onOpenChange={setConfirmEmpty}
        title="Empty the recycle bin?"
        description={`All ${pluralize(items.length, "item")} and everything inside them will be permanently deleted, including any files. This can't be undone.`}
        confirmLabel="Empty recycle bin"
        destructive
        onConfirm={async () => {
          try {
            await emptyTrash(getSupabase());
            toast.success("The recycle bin is empty.");
            setConfirmEmpty(false);
            await afterDelete();
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </div>
  );
}
