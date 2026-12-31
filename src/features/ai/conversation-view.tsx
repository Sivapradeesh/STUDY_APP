"use client";

import { Check, Copy, Download, FileText, Image as ImageIcon, NotebookPen, Send, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { ContextSource, SkippedItem } from "@/lib/ai/context";
import { AI_TOOLS, type AiToolId, type StructuredResult } from "@/lib/ai/tools";
import { cn } from "@/lib/utils";
import type { AiMessage } from "@/services/ai";

import { Markdown } from "./markdown";
import { StructuredView } from "./results";
import { SaveNoteDialog } from "./save-note-dialog";

type Meta = { tool?: AiToolId; sources?: ContextSource[]; structured?: StructuredResult; stopped?: boolean; image?: string | null };

export type LiveTurn = {
  question: string;
  answer: string;
  sources: ContextSource[];
  skipped: SkippedItem[];
  privateSkipped: number;
  status: "waiting" | "streaming" | "done" | "error";
};

function downloadMarkdown(text: string, title: string) {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "AI answer"}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Sources({ sources }: { sources: ContextSource[] }) {
  if (!sources.length) return null;
  return (
    <details className="mt-3 text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none">Based on {sources.length === 1 ? "1 source" : `${sources.length} sources`}</summary>
      <ol className="mt-2 space-y-1">
        {sources.map((s) => (
          <li key={s.n} className="flex items-center gap-1.5">
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-primary/15 px-1 text-[10px] font-semibold text-primary">{s.n}</span>
            {s.type === "note" ? <NotebookPen className="size-3.5" /> : <FileText className="size-3.5" />}
            <a className="truncate hover:underline" href={s.type === "note" ? `/notes/open?id=${s.id}` : `/documents/view?id=${s.id}`}>
              {s.title}
            </a>
            {s.truncated && <span>(shortened)</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}

function AnswerActions({ text, sources, title, subjectId, folderId }: { text: string; sources: ContextSource[]; title: string; subjectId: string | null; folderId: string | null }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            toast.error("Couldn't copy. Select the text and copy it instead.");
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy"}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setSaving(true)}>
        <NotebookPen />
        Save as note
      </Button>
      <Button variant="ghost" size="sm" onClick={() => downloadMarkdown(text, title)}>
        <Download />
        Download
      </Button>
      <SaveNoteDialog
        open={saving}
        onOpenChange={setSaving}
        markdown={text}
        sources={sources}
        defaultTitle={title}
        defaultDestination={{ subjectId, folderId }}
      />
    </div>
  );
}

function Skipped({ skipped, privateSkipped }: { skipped: SkippedItem[]; privateSkipped: number }) {
  if (!skipped.length && !privateSkipped) return null;
  return (
    <Alert className="mb-3">
      <AlertDescription className="text-xs">
        {privateSkipped > 0 && <p>{privateSkipped === 1 ? "1 private folder was" : `${privateSkipped} private folders were`} left out. Pick a private folder directly to include it.</p>}
        {skipped.slice(0, 5).map((s) => (
          <p key={`${s.type}:${s.id}`}>
            <span className="font-medium">{s.title}</span>: {s.reason}
          </p>
        ))}
        {skipped.length > 5 && <p>…and {skipped.length - 5} more.</p>}
      </AlertDescription>
    </Alert>
  );
}

export function ConversationView({
  title,
  messages,
  loading,
  live,
  busy,
  subjectId,
  folderId,
  onSend,
  onStop,
}: {
  title: string;
  messages: AiMessage[];
  loading: boolean;
  live: LiveTurn | null;
  busy: boolean;
  subjectId: string | null;
  folderId: string | null;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const liveLength = live?.answer.length ?? 0;
  const count = messages.length;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [count, liveLength]);

  const lastSubject = useMemo(() => subjectId, [subjectId]);

  function send() {
    const text = draft.trim();
    if (!text || busy) return;
    onSend(text);
    setDraft("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 pb-4">
        {loading && (
          <div className="space-y-3">
            <Skeleton className="ml-auto h-10 w-2/3" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}
        {messages.map((m) => {
          const meta = (m.metadata ?? {}) as Meta;
          if (m.role === "user") {
            return (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">
                  {meta.image && (
                    <span className="mb-1 flex items-center gap-1 text-xs opacity-80">
                      <ImageIcon className="size-3.5" /> Image (not stored)
                    </span>
                  )}
                  {m.content}
                </div>
              </div>
            );
          }
          return (
            <div key={m.id} className="rounded-2xl border bg-card p-4 sm:p-5">
              {meta.structured ? <StructuredView result={meta.structured} subjectId={lastSubject} messageId={m.id} /> : <Markdown text={m.content} sources={meta.sources} />}
              {meta.stopped && <p className="mt-2 text-xs text-muted-foreground">Stopped before the end.</p>}
              <Sources sources={meta.sources ?? []} />
              <AnswerActions
                text={m.content}
                sources={meta.sources ?? []}
                title={meta.tool && meta.tool !== "chat" ? title : "AI answer"}
                subjectId={subjectId}
                folderId={folderId}
              />
            </div>
          );
        })}
        {live && (
          <>
            {live.question && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">{live.question}</div>
              </div>
            )}
            <div className="rounded-2xl border bg-card p-4 sm:p-5" aria-live="polite" aria-busy={live.status !== "done"}>
              <Skipped skipped={live.skipped} privateSkipped={live.privateSkipped} />
              {live.answer ? (
                <Markdown text={live.answer} sources={live.sources} />
              ) : (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner /> Thinking…
                </div>
              )}
            </div>
          </>
        )}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-0 -mx-1 border-t bg-background/95 px-1 pt-3 pb-1 backdrop-blur">
        <div className="flex items-end gap-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Ask a follow-up question…"
            rows={1}
            maxLength={8000}
            className="max-h-40 min-h-11 resize-none"
            aria-label="Follow-up question"
          />
          {busy ? (
            <Button variant="outline" size="icon" className="size-11" onClick={onStop} aria-label="Stop">
              <Square />
            </Button>
          ) : (
            <Button size="icon" className="size-11" onClick={send} disabled={!draft.trim()} aria-label="Send">
              <Send />
            </Button>
          )}
        </div>
        <p className={cn("mt-1.5 text-[11px] text-muted-foreground")}>AI can make mistakes. Check important facts against your material.</p>
      </div>
    </div>
  );
}

export function toolLabel(tool: unknown) {
  return typeof tool === "string" && tool in AI_TOOLS ? AI_TOOLS[tool as AiToolId].label : "Chat";
}
