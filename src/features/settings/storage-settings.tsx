"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HardDrive, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserId } from "@/features/auth/auth-provider";
import { DocumentIcon } from "@/features/documents/document-icon";
import { useStorageUsage } from "@/features/documents/hooks";
import { kindLabel } from "@/lib/files/file-types";
import { localDb } from "@/lib/offline/db";
import { getSupabase } from "@/lib/supabase/client";
import { formatBytes, pluralize } from "@/lib/utilities/format";
import { largestDocuments } from "@/services/documents";
import { SettingsCard } from "./settings-card";

export function StorageSettings() {
  return (
    <div className="space-y-6">
      <CloudStorage />
      <DeviceStorage />
    </div>
  );
}

function CloudStorage() {
  const userId = useUserId();
  const usage = useStorageUsage();
  const largest = useQuery({ queryKey: ["documents", "largest"], queryFn: () => largestDocuments(getSupabase(), userId) });

  if (usage.isPending) return <Skeleton className="h-72 rounded-2xl" />;
  if (usage.isError || !usage.data) {
    return (
      <SettingsCard title="Your storage">
        <div role="alert" className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          Storage details couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => usage.refetch()}>
            Try again
          </Button>
        </div>
      </SettingsCard>
    );
  }

  const u = usage.data;
  const quota = u.quota_bytes ?? 0;
  const kinds = Object.entries(u.by_kind).sort((a, b) => b[1] - a[1]);
  const activeBytes = u.used_bytes - u.trashed_bytes;

  return (
    <SettingsCard
      title="Your storage"
      description="Files in Documents, including recordings and scans. Images inside notes and flashcards aren't counted."
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-2xl font-semibold tracking-tight">
              {formatBytes(u.used_bytes)}
              {quota > 0 && <span className="text-base font-normal text-muted-foreground"> of {formatBytes(quota, 0)}</span>}
            </p>
            <p className="text-sm text-muted-foreground">{pluralize(u.file_count, "file")}</p>
          </div>
          {quota > 0 && <Progress value={Math.min(100, (u.used_bytes / quota) * 100)} className="h-2" aria-label={`${formatBytes(u.used_bytes)} of ${formatBytes(quota, 0)} used`} />}
          {u.max_upload_bytes ? <p className="text-xs text-muted-foreground">Each file can be up to {formatBytes(u.max_upload_bytes, 0)}.</p> : null}
        </div>

        {kinds.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">By type</h3>
            <ul className="grid gap-2">
              {kinds.map(([kind, bytes]) => (
                <li key={kind} className="flex items-center gap-3">
                  <DocumentIcon kind={kind} size="sm" />
                  <span className="w-24 shrink-0 text-sm">{kindLabel(kind)}</span>
                  <Progress value={activeBytes ? (bytes / activeBytes) * 100 : 0} className="h-1.5 flex-1" aria-label={`${kindLabel(kind)}: ${formatBytes(bytes)}`} />
                  <span className="w-20 shrink-0 text-right text-sm text-muted-foreground tabular">{formatBytes(bytes)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 p-3 text-sm">
          <span className="flex items-center gap-2">
            <Trash2 className="size-4 text-muted-foreground" aria-hidden />
            {u.trashed_bytes > 0 ? `${formatBytes(u.trashed_bytes)} is in the recycle bin and still counts until it's emptied.` : "Nothing in the recycle bin is using space."}
          </span>
          <Button asChild variant="outline" size="sm">
            <Link href="/trash">Open recycle bin</Link>
          </Button>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium">Largest files</h3>
          {largest.isPending ? (
            <Skeleton className="h-32 rounded-xl" />
          ) : !largest.data?.length ? (
            <p className="text-sm text-muted-foreground">No files yet.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {largest.data.map((doc) => (
                <li key={doc.id}>
                  <Link href={`/documents/view?id=${doc.id}`} className="flex items-center gap-3 px-3 py-2 transition-colors hover:bg-accent/50">
                    <DocumentIcon kind={doc.kind} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm">{doc.name}</span>
                    <span className="shrink-0 text-sm text-muted-foreground tabular">{formatBytes(doc.size_bytes)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </SettingsCard>
  );
}

function DeviceStorage() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const device = useQuery({
    queryKey: ["device-storage", userId],
    queryFn: async () => {
      const files = await localDb.files.where("userId").equals(userId).toArray().catch(() => []);
      const estimate = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => null) : null;
      return { count: files.length, bytes: files.reduce((n, f) => n + f.size, 0), estimate };
    },
  });

  async function clearOffline() {
    await localDb.files.where("userId").equals(userId).delete();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["device-storage"] }),
      queryClient.invalidateQueries({ queryKey: ["offline-files"] }),
      queryClient.invalidateQueries({ queryKey: ["document-blob"] }),
    ]);
    toast.success("Offline copies removed from this device", { description: "The files are still in your library." });
  }

  return (
    <SettingsCard title="On this device" description="Copies of documents you chose to keep for offline reading. Removing them doesn't delete the files from your library.">
      {device.isPending ? (
        <Skeleton className="h-16 rounded-xl" />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <HardDrive className="size-5 text-muted-foreground" aria-hidden />
            <div className="text-sm">
              <p className="font-medium">{device.data?.count ? `${pluralize(device.data.count, "offline copy", "offline copies")} · ${formatBytes(device.data.bytes)}` : "No offline copies"}</p>
              {device.data?.estimate?.usage != null && (
                <p className="text-xs text-muted-foreground">
                  Pulsera uses {formatBytes(device.data.estimate.usage)} on this device in total
                  {device.data.estimate.quota ? `, of about ${formatBytes(device.data.estimate.quota, 0)} the browser allows` : ""}.
                </p>
              )}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)} disabled={!device.data?.count}>
            Remove offline copies
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Remove offline copies?"
        description="The documents stay in your library and can be kept offline again at any time. Unsynced notes are not affected."
        confirmLabel="Remove copies"
        onConfirm={clearOffline}
      />
    </SettingsCard>
  );
}
