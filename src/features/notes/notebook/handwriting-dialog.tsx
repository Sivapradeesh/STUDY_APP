"use client";

import { Check, Copy, NotebookPen, ScanText, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { features } from "@/config/features";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { useAiConsent, useAiStatus } from "@/features/ai/hooks";
import { useCreateNote } from "@/features/notes/hooks";
import { HandwritingError, recogniseHandwriting, renderInk, textToDoc, type HandwritingEngine } from "./handwriting";
import type { Stroke } from "./ink";

type Phase = { state: "idle" } | { state: "reading"; label: string } | { state: "done" } | { state: "error"; message: string };

type Props = {
  /** The handwriting to read; null closes the dialog. */
  strokes: Stroke[] | null;
  onClose: () => void;
  noteTitle: string;
  destination: Destination;
};

/**
 * Turns handwriting into typed text. The AI reader is used when this server has
 * AI and the student agreed to it; otherwise the text reader on this device.
 * The result can be corrected, copied, or saved as a typed note.
 */
export function HandwritingDialog({ strokes, onClose, noteTitle, destination }: Props) {
  const open = !!strokes;
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-2xl">{strokes && <Reader strokes={strokes} onClose={onClose} noteTitle={noteTitle} destination={destination} />}</DialogContent>
    </Dialog>
  );
}

function Reader({ strokes, onClose, noteTitle, destination: initialDestination }: Omit<Props, "strokes"> & { strokes: Stroke[] }) {
  const router = useRouter();
  const status = useAiStatus();
  const consent = useAiConsent();
  const create = useCreateNote();
  const aiReady = features.ai && !!status.data?.configured && consent.consented;
  const decided = !features.ai || status.isError || (!status.isPending && !consent.loading);
  const [engine, setEngine] = useState<HandwritingEngine | null>(null);
  const [phase, setPhase] = useState<Phase>({ state: "idle" });
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(`${noteTitle} (typed)`);
  const [destination, setDestination] = useState(initialDestination);
  const abort = useRef<AbortController | null>(null);

  const preview = useMemo(() => renderInk(strokes)?.toDataURL("image/png") ?? null, [strokes]);

  async function read(which: HandwritingEngine) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setEngine(which);
    setPhase({ state: "reading", label: which === "ai" ? "Reading with AI…" : "Preparing the text reader…" });
    try {
      const result = await recogniseHandwriting(strokes, which, {
        signal: controller.signal,
        onProgress: (label) => !controller.signal.aborted && setPhase({ state: "reading", label }),
      });
      if (controller.signal.aborted) return;
      setText(result);
      setPhase({ state: "done" });
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof HandwritingError || error instanceof Error ? error.message : "The handwriting couldn't be read.";
      setPhase({ state: "error", message });
    }
  }

  // Start reading as soon as we know which reader to use; stop if the dialog closes.
  useEffect(() => {
    if (!decided) return;
    const timer = window.setTimeout(() => void read(aiReady ? "ai" : "device"), 0);
    return () => {
      window.clearTimeout(timer);
      abort.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- starts once, when the readers are known
  }, [decided]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copying isn't allowed here. Select the text and copy it instead.");
    }
  }

  async function save() {
    const body = text.trim();
    if (!body) return;
    const note = await create.mutateAsync({
      title: title.trim() || "Typed from handwriting",
      noteType: "text",
      subjectId: destination.subjectId,
      folderId: destination.folderId,
      content: textToDoc(body),
      contentText: body,
    });
    onClose();
    toast.success("Saved as a typed note", { action: { label: "Open", onClick: () => router.push(`/notes/open?id=${note.id}`) } });
  }

  const reading = phase.state === "reading";
  const other: HandwritingEngine = engine === "ai" ? "device" : "ai";

  return (
    <>
      <DialogHeader>
        <DialogTitle>Handwriting to text</DialogTitle>
        <DialogDescription>
          {engine === "ai"
            ? "Read by the AI. Only a picture of the selected writing is sent, not the rest of the page or note."
            : "Read on this device, so nothing is uploaded. It reads neat, separate letters best; joined-up writing may come out wrong."}
        </DialogDescription>
      </DialogHeader>

      {preview && (
        <div className="bg-muted/40 max-h-36 overflow-auto rounded-md border p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL */}
          <img src={preview} alt="The handwriting being read" className="mx-auto max-h-32 w-auto object-contain" />
        </div>
      )}

      {saving ? (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="hw-note-title">Title</Label>
            <Input id="hw-note-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <DestinationSelect value={destination} onChange={setDestination} idPrefix="hw-note" />
        </div>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor="hw-text">Text</Label>
          {reading ? (
            <div className="text-muted-foreground flex h-40 items-center justify-center gap-2 rounded-md border text-sm" aria-live="polite">
              <Spinner /> {phase.label}
            </div>
          ) : (
            <Textarea
              id="hw-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              className="font-mono text-sm"
              placeholder={phase.state === "error" ? "" : "The text appears here."}
            />
          )}
          {phase.state === "error" && (
            <p className="text-destructive text-sm" role="alert">
              {phase.message}
            </p>
          )}
          {phase.state === "done" && <p className="text-muted-foreground text-xs">Check the text and correct anything misread before you use it.</p>}
          <ReaderChoice engine={engine} other={other} aiReady={aiReady} aiConfigured={!!status.data?.configured} disabled={reading} onRead={(e) => void read(e)} />
        </div>
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {saving ? (
          <>
            <Button variant="outline" onClick={() => setSaving(false)}>
              Back
            </Button>
            <Button onClick={() => void save()} disabled={create.isPending || !text.trim()}>
              {create.isPending && <Spinner />} Save note
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void copy()} disabled={reading || !text.trim()}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
              </Button>
              <Button onClick={() => setSaving(true)} disabled={reading || !text.trim()}>
                <NotebookPen /> Save as typed note
              </Button>
            </div>
          </>
        )}
      </DialogFooter>
    </>
  );
}

function ReaderChoice({
  engine,
  other,
  aiReady,
  aiConfigured,
  disabled,
  onRead,
}: {
  engine: HandwritingEngine | null;
  other: HandwritingEngine;
  aiReady: boolean;
  aiConfigured: boolean;
  disabled: boolean;
  onRead: (engine: HandwritingEngine) => void;
}) {
  if (!engine) return null;
  if (other === "device") {
    return (
      <Button variant="ghost" size="sm" className="justify-self-start" disabled={disabled} onClick={() => onRead("device")}>
        <ScanText /> Read on this device instead
      </Button>
    );
  }
  if (aiReady) {
    return (
      <Button variant="ghost" size="sm" className="justify-self-start" disabled={disabled} onClick={() => onRead("ai")}>
        <Sparkles /> Read with AI instead (better with joined-up writing)
      </Button>
    );
  }
  if (features.ai && aiConfigured) {
    return (
      <p className="text-muted-foreground text-xs">
        For joined-up writing, the AI reads better.{" "}
        <Link href="/ai" className="text-primary underline underline-offset-2">
          Agree to AI use
        </Link>{" "}
        to use it.
      </p>
    );
  }
  return <p className="text-muted-foreground text-xs">AI handwriting reading isn&apos;t set up on this server, so this device&apos;s reader is used.</p>;
}
