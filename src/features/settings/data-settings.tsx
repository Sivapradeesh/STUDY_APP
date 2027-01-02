"use client";

import { Download, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { features } from "@/config/features";
import { AiSettings } from "@/features/ai/ai-settings";
import { useUserId } from "@/features/auth/auth-provider";
import { deleteAllFiles } from "@/lib/storage/cleanup";
import { getSupabase, type PulseraClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import type { Database } from "@/types/database";
import { RestoreBackupCard } from "./restore-backup";
import { SettingsCard } from "./settings-card";

type TableName = keyof Database["public"]["Tables"];

/** Everything a user owns. Row-level security limits each query to the signed-in user's rows. */
const EXPORT_TABLES: TableName[] = [
  "profiles",
  "user_preferences",
  "subject_groups",
  "subjects",
  "folders",
  "notes",
  "note_pages",
  "note_versions",
  "documents",
  "document_conversion_history",
  "study_sessions",
  "study_goals",
  "study_journal",
  "tasks",
  "task_completions",
  "exams",
  "flashcard_decks",
  "flashcards",
  "flashcard_reviews",
  "practice_tests",
  "practice_attempts",
  "ai_conversations",
  "ai_messages",
  "bookmarks",
  "notifications",
  "achievements",
  "daily_challenges",
  "trash_batches",
];

const PAGE = 1000;

async function exportAll(supabase: PulseraClient) {
  const tables: Record<string, unknown[]> = {};
  for (const table of EXPORT_TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase.from(table).select("*").range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    tables[table] = rows;
  }
  return { app: "Pulsera", format: 1, exported_at: new Date().toISOString(), tables };
}

export function DataSettings() {
  const userId = useUserId();
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function download() {
    setExporting(true);
    try {
      const data = await exportAll(getSupabase());
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pulsera-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Your data has been downloaded");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <SettingsCard
        title="Download your data"
        description={
          <>
            A JSON file with your profile, subjects, folders and everything else you have saved in Pulsera.
            {features.documents && " Uploaded files aren't inside it; download those from Documents."}
          </>
        }
      >
        <Button variant="outline" onClick={download} disabled={exporting}>
          {exporting ? <Spinner /> : <Download />} {exporting ? "Preparing…" : "Download my data"}
        </Button>
      </SettingsCard>

      <RestoreBackupCard />

      <SettingsCard title="Privacy" description="How Pulsera handles your information.">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Your subjects, notes, files and study history are visible only to you. The database refuses access to anyone else.</li>
          <li>Files are kept in private storage and opened through short-lived links.</li>
          <li>Signing out removes the copies kept on this device for offline use.</li>
          {features.ai && <li>AI features send only the content you choose, never your profile details.</li>}
        </ul>
      </SettingsCard>

      {features.ai && <AiSettings />}

      <SettingsCard title="Delete account" tone="danger" description="Permanently deletes your account, all your data and all your files. This can't be undone.">
        <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
          <Trash2 /> Delete my account
        </Button>
      </SettingsCard>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} userId={userId} />
    </div>
  );
}

function DeleteAccountDialog({ open, onOpenChange, userId }: { open: boolean; onOpenChange: (open: boolean) => void; userId: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const confirmed = text.trim().toUpperCase() === "DELETE";

  async function remove() {
    setPending(true);
    try {
      const supabase = getSupabase();
      await deleteAllFiles(supabase, userId);
      const { error } = await supabase.rpc("delete_my_account");
      if (error) throw error;
      // The account no longer exists; this clears the session and everything stored on this device.
      await supabase.auth.signOut({ scope: "local" });
      toast.success("Your account has been deleted");
      router.replace("/");
    } catch (error) {
      toast.error(errorMessage(error));
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        onOpenChange(next);
        if (!next) setText("");
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            Your subjects, folders, notes, files, study history and settings will be permanently deleted. Download your data first if you
            want a copy.
          </DialogDescription>
        </DialogHeader>
        <Field className="my-4">
          <FieldLabel htmlFor="delete-confirm">Type DELETE to confirm</FieldLabel>
          <Input id="delete-confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
          <FieldDescription>This can&apos;t be undone.</FieldDescription>
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={remove} disabled={!confirmed || pending}>
            {pending && <Spinner />} Delete account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
