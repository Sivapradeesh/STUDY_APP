"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { useTimeZone } from "@/hooks/use-profile";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { pluralize } from "@/lib/utilities/format";
import {
  backupContents,
  BackupError,
  parseBackup,
  restoreBackup,
  RestoreStoppedError,
  type Backup,
  type RestoreCounts,
  type RestoreProgress,
} from "@/services/backup";
import { SettingsCard } from "./settings-card";

/** Large enough for years of notes; beyond this, parsing could freeze a phone. */
const MAX_FILE_BYTES = 100 * 1024 * 1024;

export function RestoreBackupCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [reading, setReading] = useState(false);

  async function readFile(file: File) {
    if (file.size > MAX_FILE_BYTES) {
      toast.error("This file is too large to restore here (more than 100 MB).");
      return;
    }
    setReading(true);
    try {
      const parsed = parseBackup(await file.text());
      if (!backupContents(parsed).length) {
        toast.error("This backup doesn't contain anything that can be restored.");
        return;
      }
      setBackup(parsed);
    } catch (error) {
      toast.error(error instanceof BackupError ? error.message : "This file couldn't be read.");
    } finally {
      setReading(false);
    }
  }

  return (
    <SettingsCard
      title="Restore from a backup"
      description="Bring back what's in a file from “Download my data”, for example after deleting something by mistake. Anything already in your account stays as it is: nothing is overwritten or deleted."
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void readFile(file);
        }}
      />
      <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={reading}>
        {reading ? <Spinner /> : <Upload />} {reading ? "Reading…" : "Choose backup file"}
      </Button>
      {backup && <RestoreDialog backup={backup} onClose={() => setBackup(null)} />}
    </SettingsCard>
  );
}

type Outcome = { counts: RestoreCounts; error: string | null };

function RestoreDialog({ backup, onClose }: { backup: Backup; onClose: () => void }) {
  const userId = useUserId();
  const zone = useTimeZone();
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<"review" | "running" | "done">("review");
  const [progress, setProgress] = useState<RestoreProgress | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const contents = backupContents(backup);
  const itemCount = contents.reduce((n, c) => n + c.count, 0);
  const sameAccount = backup.sourceUser !== null && backup.sourceUser === userId;
  const madeOn = backup.exportedAt
    ? new Date(backup.exportedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone })
    : null;

  async function run() {
    setPhase("running");
    try {
      setOutcome({ counts: await restoreBackup(getSupabase(), backup, setProgress), error: null });
    } catch (error) {
      setOutcome({
        counts: error instanceof RestoreStoppedError ? error.counts : { restored: 0, present: 0, skipped: 0 },
        error: errorMessage(error),
      });
    } finally {
      setPhase("done");
      void queryClient.invalidateQueries();
    }
  }

  const running = phase === "running";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !running) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!running}
        onEscapeKeyDown={(e) => running && e.preventDefault()}
        onInteractOutside={(e) => running && e.preventDefault()}
        className="sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>Restore from backup</DialogTitle>
          <DialogDescription>{madeOn ? `Backup made ${madeOn}.` : "This backup doesn't say when it was made."}</DialogDescription>
        </DialogHeader>

        {phase === "review" && (
          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              {sameAccount
                ? "Anything from this backup that's missing from your account will be added back. Items you still have are left exactly as they are."
                : "This backup comes from a different account. Its items will be added to this account as copies; nothing here is changed or removed."}
            </p>
            <div>
              <h3 className="mb-1.5 font-medium">In this backup</h3>
              <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                {contents.map((c) => (
                  <li key={c.table} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">{c.label}</span>
                    <span className="tabular-nums">{c.count.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <h3 className="mb-1 font-medium">Not restored</h3>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {backup.fileCount > 0 && (
                  <li>
                    {pluralize(backup.fileCount, "file")} (documents, scans and recordings). Backups list them but don&apos;t contain the files themselves.
                  </li>
                )}
                <li>Pictures inside notes and flashcards that have since been deleted{sameAccount ? "" : ", and pictures stored in the other account"}.</li>
                <li>Your profile and settings, which stay as they are now.</li>
                <li>Badges and daily challenges, which are worked out again from your restored activity.</li>
              </ul>
            </div>
          </div>
        )}

        {running && (
          <div className="space-y-3 py-2" role="status" aria-live="polite">
            <p className="text-sm">
              Restoring {progress?.label.toLowerCase() ?? "your data"}… <span className="text-muted-foreground">Keep this page open.</span>
            </p>
            <Progress value={progress && progress.total ? (progress.done / progress.total) * 100 : 0} aria-label="Restore progress" />
          </div>
        )}

        {phase === "done" && outcome && <RestoreSummary outcome={outcome} />}

        <DialogFooter>
          {phase === "review" && (
            <>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={() => void run()}>Restore {pluralize(itemCount, "item")}</Button>
            </>
          )}
          {running && (
            <Button disabled>
              <Spinner /> Restoring…
            </Button>
          )}
          {phase === "done" && <Button onClick={onClose}>Done</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RestoreSummary({ outcome }: { outcome: Outcome }) {
  const { counts, error } = outcome;
  return (
    <div className="space-y-3 text-sm" role="status">
      {error ? (
        <p className="flex gap-2 text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            The restore stopped before it finished: {error} What was restored so far is kept. Restoring the same file again carries on where it stopped.
          </span>
        </p>
      ) : (
        <p className="flex gap-2">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span>Restore finished.</span>
        </p>
      )}
      <ul className="space-y-1 text-muted-foreground">
        <li>
          <span className="font-medium text-foreground tabular-nums">{counts.restored.toLocaleString()}</span> {counts.restored === 1 ? "item was" : "items were"} added back.
        </li>
        <li>
          <span className="font-medium text-foreground tabular-nums">{counts.present.toLocaleString()}</span> {counts.present === 1 ? "was" : "were"} already in your account and left as {counts.present === 1 ? "it was" : "they were"}.
        </li>
        {counts.skipped > 0 && (
          <li>
            <span className="font-medium text-foreground tabular-nums">{counts.skipped.toLocaleString()}</span> couldn&apos;t be restored, for example a bookmark to a file that&apos;s no longer here, a journal entry for a day you&apos;ve written about since, or a timer that was still running when the backup was made.
          </li>
        )}
      </ul>
    </div>
  );
}
