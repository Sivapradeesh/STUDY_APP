"use client";

import { CheckCircle2, Download, FolderDown, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { documentHref, downloadBlob } from "@/features/documents/document-actions";
import { saveGeneratedFile } from "@/features/documents/upload";
import { zipFiles } from "@/lib/pdf/browser-tools";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { formatBytes } from "@/lib/utilities/format";
import { linkConversionOutput, logConversion, type DocumentSource } from "@/services/documents";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import type { SourceFile } from "./source-files";

export type ToolOutput = { name: string; blob: Blob };
export type ToolResult = { outputs: ToolOutput[]; note?: string; historyId: string | null };

/**
 * Runs a tool: tracks progress, times it, and records it in the conversion
 * history (completed or failed). History is best effort: a failure to record
 * never hides the result.
 */
export function useToolRun(operation: string, inputs: SourceFile[], provider: "browser" | "server" = "browser") {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<ToolResult | null>(null);
  const queryClient = useQueryClient();

  const run = useCallback(
    async (work: (onProgress: (done: number, total: number) => void) => Promise<{ outputs: ToolOutput[]; note?: string; options?: Record<string, unknown> }>) => {
      setBusy(true);
      setProgress(null);
      setResult(null);
      const started = performance.now();
      const base = {
        operation,
        inputNames: inputs.map((i) => i.name),
        inputDocumentIds: inputs.flatMap((i) => (i.document ? [i.document.id] : [])),
        provider,
      };
      try {
        const out = await work((done, total) => setProgress(total ? done / total : null));
        let historyId: string | null = null;
        try {
          historyId = await logConversion(getSupabase(), {
            ...base,
            status: "completed",
            outputName: out.outputs.length === 1 ? out.outputs[0].name : `${out.outputs.length} files`,
            outputSize: out.outputs.reduce((s, o) => s + o.blob.size, 0),
            options: out.options,
            durationMs: performance.now() - started,
          });
          void queryClient.invalidateQueries({ queryKey: qk.conversions });
        } catch {
          // History is optional.
        }
        setResult({ outputs: out.outputs, note: out.note, historyId });
      } catch (error) {
        const message = errorMessage(error);
        toast.error(message);
        void logConversion(getSupabase(), { ...base, status: "failed", error: message, durationMs: performance.now() - started })
          .then(() => queryClient.invalidateQueries({ queryKey: qk.conversions }))
          .catch(() => undefined);
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [operation, inputs, provider, queryClient],
  );

  return { busy, progress, result, run, reset: () => setResult(null) };
}

export function RunProgress({ busy, progress, label = "Working…" }: { busy: boolean; progress: number | null; label?: string }) {
  if (!busy) return null;
  return (
    <div className="grid gap-2" role="status" aria-live="polite">
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner className="size-4" /> {label}
        {progress != null && ` ${Math.round(progress * 100)}%`}
      </p>
      {progress != null && <Progress value={progress * 100} className="h-1.5" />}
    </div>
  );
}

function mimeOf(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "txt") return "text/plain";
  if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (ext === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  return "application/octet-stream";
}

export function ResultPanel({
  result,
  inputs,
  onReset,
  zipName,
  source = "pdf_tool",
}: {
  result: ToolResult;
  inputs: SourceFile[];
  onReset: () => void;
  zipName?: string;
  source?: DocumentSource;
}) {
  const userId = useUserId();
  const first = inputs.find((i) => i.document)?.document;
  const [destination, setDestination] = useState<Destination>({ subjectId: first?.subject_id ?? null, folderId: first?.folder_id ?? null });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string }[]>([]);
  const total = result.outputs.reduce((s, o) => s + o.blob.size, 0);

  async function downloadAll() {
    if (result.outputs.length === 1) return downloadBlob(result.outputs[0].blob, result.outputs[0].name);
    try {
      downloadBlob(await zipFiles(result.outputs.map((o) => ({ name: o.name, data: o.blob }))), zipName ?? "Pulsera files.zip");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function save() {
    setSaving(true);
    const done: { id: string; name: string }[] = [];
    try {
      for (const output of result.outputs) {
        const doc = await saveGeneratedFile(output.blob, output.name, mimeOf(output.name), { userId, ...destination, source });
        done.push({ id: doc.id, name: doc.name });
      }
      if (result.historyId && done[0]) void linkConversionOutput(getSupabase(), result.historyId, done[0].id).catch(() => undefined);
      toast.success(done.length === 1 ? "Saved to Documents" : `${done.length} files saved to Documents`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaved(done);
      setSaving(false);
    }
  }

  return (
    <div className="bg-card grid gap-4 rounded-xl border p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="text-primary mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {result.outputs.length === 1 ? result.outputs[0].name : `${result.outputs.length} files ready`} · {formatBytes(total)}
          </p>
          {result.note && <p className="text-muted-foreground mt-0.5 text-sm">{result.note}</p>}
          {result.outputs.length > 1 && (
            <ul className="text-muted-foreground mt-2 max-h-32 overflow-auto text-xs">
              {result.outputs.map((o) => (
                <li key={o.name} className="flex justify-between gap-3">
                  <span className="truncate">{o.name}</span>
                  <button type="button" className="text-primary shrink-0 hover:underline" onClick={() => downloadBlob(o.blob, o.name)}>
                    Download
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void downloadAll()}>
          <Download /> {result.outputs.length > 1 ? "Download all (ZIP)" : "Download"}
        </Button>
        <Button variant="outline" onClick={onReset}>
          <RotateCcw /> Start over
        </Button>
      </div>
      <div className="grid gap-3 border-t pt-4">
        <p className="text-sm font-medium">Save to Documents</p>
        {saved.length > 0 ? (
          <div className="text-sm">
            {saved.map((s) => (
              <Link key={s.id} href={documentHref(s.id)} className="text-primary block truncate hover:underline">
                Open {s.name}
              </Link>
            ))}
          </div>
        ) : (
          <>
            <DestinationSelect value={destination} onChange={setDestination} idPrefix="result" />
            <div>
              <Button variant="secondary" onClick={() => void save()} disabled={saving}>
                {saving ? <Spinner /> : <FolderDown />} Save {result.outputs.length > 1 ? `${result.outputs.length} files` : ""}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
