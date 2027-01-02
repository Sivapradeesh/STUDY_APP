"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, NotebookPen, Pencil, ScanText, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { features } from "@/config/features";
import { AiRequestError } from "@/features/ai/api";
import { useAiConsent } from "@/features/ai/hooks";
import { SaveNoteDialog } from "@/features/ai/save-note-dialog";
import { baseName } from "@/lib/files/file-types";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { getDocumentTextWithSource, saveDocumentText, type DocumentSummary } from "@/services/documents";

export type TextSource = "ocr" | "transcript";

export function useDocumentText(id: string, enabled = true) {
  return useQuery({ queryKey: [...qk.document(id), "text"], queryFn: () => getDocumentTextWithSource(getSupabase(), id), enabled });
}

function useRefreshText(id: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: qk.document(id) });
    void queryClient.invalidateQueries({ queryKey: qk.documents });
  };
}

/**
 * The words in a file that has no text of its own (a recording's transcript,
 * a photo's recognised text): read, copy, correct, keep as a note, and the
 * action that produces them.
 */
export function DocumentTextPanel({
  doc,
  offline,
  source,
  title,
  emptyText,
  action,
  collapsible = false,
}: {
  doc: DocumentSummary;
  offline: boolean;
  source: TextSource;
  title: string;
  emptyText: string;
  /** Produces the text; it gets a callback that stores it. */
  action?: (store: (text: string) => Promise<void>, hasText: boolean) => ReactNode;
  /** Shows only a summary line until opened (for long PDFs, where the text sits above the pages). */
  collapsible?: boolean;
}) {
  const text = useDocumentText(doc.id, !offline);
  const refresh = useRefreshText(doc.id);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [open, setOpen] = useState(!collapsible);
  const value = text.data?.source === "pdf" || text.data?.source === "plain" ? null : text.data?.text;

  async function store(next: string) {
    await saveDocumentText(getSupabase(), doc.id, next, source);
    refresh();
  }

  async function saveEdit() {
    if (editing === null) return;
    setSaving(true);
    try {
      await store(editing);
      setEditing(null);
      toast.success("Text saved");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    if (!value) return;
    await navigator.clipboard.writeText(value).catch(() => toast.error("Couldn't copy. Select the text and copy it instead."));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  if (offline) return null;

  return (
    <section className="mt-4 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="document-text-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {collapsible && value ? (
          <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 font-semibold" aria-expanded={open} id="document-text-heading">
            <ChevronDown className={open ? "size-4 transition-transform" : "size-4 -rotate-90 transition-transform"} aria-hidden />
            {title}
            <span className="text-muted-foreground text-xs font-normal">{value.split(/\s+/).filter(Boolean).length.toLocaleString()} words</span>
          </button>
        ) : (
          <h2 id="document-text-heading" className="font-semibold">
            {title}
          </h2>
        )}
        <div className="flex flex-wrap gap-2">
          {value && editing === null && (
            <>
              <Button variant="outline" size="sm" onClick={() => void copy()}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
              </Button>
              {features.notes && (
                <Button variant="outline" size="sm" onClick={() => setNoteOpen(true)}>
                  <NotebookPen /> Save as note
                </Button>
              )}
            </>
          )}
          {editing === null && !text.isPending && (
            <Button variant="outline" size="sm" onClick={() => setEditing(value ?? "")}>
              <Pencil /> {value ? "Edit" : "Type it in"}
            </Button>
          )}
          {editing === null && !text.isPending && action?.(store, !!value)}
        </div>
      </div>
      {text.isPending ? (
        <Skeleton className="h-24" />
      ) : editing !== null ? (
        <div className="grid gap-3">
          <Textarea rows={10} value={editing} onChange={(e) => setEditing(e.target.value)} maxLength={400_000} aria-label={title} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void saveEdit()} disabled={saving}>
              {saving && <Spinner />} Save
            </Button>
          </div>
        </div>
      ) : value ? (
        open && <div className="max-h-96 overflow-y-auto rounded-lg bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre-wrap">{value}</div>
      ) : (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      )}
      {value && (
        <SaveNoteDialog
          open={noteOpen}
          onOpenChange={setNoteOpen}
          markdown={value.replace(/([\\`*_#>[\]|~$-])/g, "\\$1").replace(/\n/g, "\n\n")}
          sources={[]}
          defaultTitle={`${baseName(doc.name)} (${source === "transcript" ? "transcript" : "text"})`}
          defaultDestination={{ subjectId: doc.subject_id, folderId: doc.folder_id }}
        />
      )}
    </section>
  );
}

type TranscribeStatus = { configured: boolean; provider: string | null; maxBytes: number };

async function transcribeDocument(documentId: string): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify({ documentId }),
  });
  const body = (await response.json().catch(() => ({}))) as { text?: string; error?: string; code?: string };
  if (!response.ok || !body.text) throw new AiRequestError(body.error ?? "Transcription failed. Try again.", body.code, response.status);
  return body.text;
}

/** "Transcribe with AI" for a recording: runs on the server with the configured AI provider. */
export function TranscribeAction({ doc, hasText }: { doc: DocumentSummary; hasText: boolean }) {
  const status = useQuery({
    queryKey: ["transcribe-status"],
    queryFn: async (): Promise<TranscribeStatus> => {
      const response = await fetch("/api/transcribe", { cache: "no-store" });
      if (!response.ok) throw new Error("status");
      return response.json();
    },
    staleTime: 10 * 60_000,
  });
  const consent = useAiConsent();
  const refresh = useRefreshText(doc.id);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (!features.ai || status.isPending || consent.loading) return null;
  if (!status.data?.configured) {
    return <span className="self-center text-xs text-muted-foreground">AI transcription isn&apos;t set up on this server.</span>;
  }
  if (doc.size_bytes > status.data.maxBytes) {
    return <span className="self-center text-xs text-muted-foreground">Over 25 MB: too long for AI transcription.</span>;
  }
  if (!consent.consented) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link href="/ai">
          <Sparkles /> Agree to AI use to transcribe
        </Link>
      </Button>
    );
  }

  async function run() {
    setBusy(true);
    const id = toast.loading("Transcribing… this can take a few minutes for a long lecture.");
    try {
      await transcribeDocument(doc.id);
      refresh();
      toast.success("Transcript ready", { id });
    } catch (error) {
      if (error instanceof AiRequestError && error.code === "consent_required") void queryClient.invalidateQueries({ queryKey: qk.preferences });
      toast.error(errorMessage(error), { id });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => (hasText ? setConfirming(true) : void run())} disabled={busy}>
        {busy ? <Spinner /> : <Sparkles />} {hasText ? "Transcribe again" : "Transcribe with AI"}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Replace the transcript?"
        description="The recording is sent to the AI provider again and the new transcript replaces the current one, including your corrections."
        confirmLabel="Transcribe again"
        onConfirm={() => void run()}
      />
    </>
  );
}

/** "Read text (OCR)" for an image or a scanned PDF: runs on this device, nothing is uploaded. */
export function OcrAction({ doc, hasText, store }: { doc: DocumentSummary; hasText: boolean; store: (text: string) => Promise<void> }) {
  const [progress, setProgress] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function run() {
    setProgress("Preparing…");
    try {
      const { recogniseImage, recognisePdf } = await import("@/lib/ocr/ocr");
      const { downloadObject } = await import("@/services/documents");
      const blob = await downloadObject(getSupabase(), doc.storage_path);
      let text: string;
      let note = "";
      if (doc.kind === "pdf") {
        const result = await recognisePdf(blob, {
          onProgress: (page, pages, p) => setProgress(pages > 1 ? `Page ${page} of ${pages} · ${Math.round(p.progress * 100)}%` : `${p.status} ${Math.round(p.progress * 100)}%`),
        });
        text = result.text;
        if (result.truncated) note = ` Only the first ${result.pages} pages were read.`;
      } else {
        text = (await recogniseImage(blob, (p) => setProgress(`${p.status} ${Math.round(p.progress * 100)}%`))).text;
      }
      if (!text.trim()) {
        toast.error("No text was found. OCR reads printed English text best; handwriting and photos at an angle may not work.");
        return;
      }
      await store(text);
      toast.success(`Text read and saved.${note}`, { description: "Search and Ask AI can now use it." });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => (hasText ? setConfirming(true) : void run())} disabled={progress !== null} aria-live="polite">
        {progress !== null ? <Spinner /> : <ScanText />} {progress ?? (hasText ? "Read again" : "Read text (OCR)")}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Read the text again?"
        description="The text is read from the file again and replaces the current text, including your corrections."
        confirmLabel="Read again"
        onConfirm={() => void run()}
      />
    </>
  );
}
