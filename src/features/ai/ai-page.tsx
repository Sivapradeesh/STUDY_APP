"use client";

import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { History, MoreHorizontal, Pencil, Plus, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { NameDialog } from "@/components/common/name-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useTimeZone } from "@/hooks/use-profile";
import { SelectionSchema, type Selection } from "@/lib/ai/context";
import { qk } from "@/lib/query-keys";
import { AI_TOOL_IDS, AI_TOOLS, type AiToolId } from "@/lib/ai/tools";
import { todayKey } from "@/lib/utilities/dates";
import { cn } from "@/lib/utils";
import type { Conversation } from "@/services/ai";

import { AiRequestError, generateStructured, imageToDataUrl, streamChat } from "./api";
import { Composer, type ComposerRequest } from "./composer";
import { ConversationView, type LiveTurn } from "./conversation-view";
import { useAiConsent, useAiStatus, useConversation, useConversations, useDeleteConversation, useMessages, useRenameConversation } from "./hooks";
import { EMPTY_SELECTION } from "./material-picker";

function initialSelection(params: URLSearchParams): Selection {
  const documentId = params.get("documentId");
  const noteId = params.get("noteId");
  const subjectId = params.get("subjectId");
  const folderId = params.get("folderId");
  const parsed = SelectionSchema.safeParse({
    subjectId: subjectId || null,
    folderIds: folderId ? [folderId] : [],
    documentIds: documentId ? [documentId] : [],
    noteIds: noteId ? [noteId] : [],
  });
  return parsed.success ? parsed.data : EMPTY_SELECTION;
}

function HistoryList({
  activeId,
  onPick,
}: {
  activeId: string | null;
  onPick: (id: string | null) => void;
}) {
  const conversations = useConversations();
  const rename = useRenameConversation();
  const remove = useDeleteConversation();
  const [renaming, setRenaming] = useState<Conversation | null>(null);
  const [deleting, setDeleting] = useState<Conversation | null>(null);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <Button onClick={() => onPick(null)} className="w-full justify-start">
        <Plus />
        New request
      </Button>
      <div className="mt-2 px-1 text-xs font-medium text-muted-foreground">History</div>
      {conversations.isPending && (
        <div className="space-y-2">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      )}
      {conversations.data?.length === 0 && <p className="px-1 text-sm text-muted-foreground">Your conversations will appear here.</p>}
      <ul className="min-h-0 space-y-0.5 overflow-y-auto">
        {conversations.data?.map((c) => (
          <li key={c.id} className="group relative">
            <button
              type="button"
              onClick={() => onPick(c.id)}
              className={cn(
                "w-full rounded-lg px-2 py-2 pr-9 text-left text-sm transition-colors hover:bg-accent",
                c.id === activeId && "bg-accent font-medium",
              )}
            >
              <span className="block truncate">{c.title}</span>
              <span className="block text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(c.last_message_at), { addSuffix: true })}</span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="absolute top-1.5 right-1 size-7 opacity-70 group-hover:opacity-100" aria-label={`Options for ${c.title}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setRenaming(c)}>
                  <Pencil />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(c)}>
                  <Trash2 />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <NameDialog
        open={!!renaming}
        onOpenChange={(open) => !open && setRenaming(null)}
        title="Rename conversation"
        label="Name"
        initialValue={renaming?.title ?? ""}
        maxLength={200}
        onSubmit={async (title) => {
          if (renaming) await rename.mutateAsync({ id: renaming.id, title });
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this conversation?"
        description="The conversation and its answers are deleted for good. Notes you saved from it stay."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          if (deleting.id === activeId) onPick(null);
        }}
      />
    </div>
  );
}

function ConsentCard() {
  const consent = useAiConsent();
  return (
    <div className="mx-auto max-w-xl rounded-2xl border bg-card p-6">
      <ShieldCheck className="mb-3 size-8 text-primary" />
      <h2 className="text-lg font-semibold">Before you use the AI assistant</h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>Your questions, and the text of the material you pick, are sent to this app&apos;s AI provider to write the answer.</li>
        <li>Your name, email and other profile details are never sent.</li>
        <li>Private folders are left out unless you pick one directly. Images are used once and not stored.</li>
        <li>Your conversations are saved to your account so you can come back to them, and you can delete them at any time.</li>
        <li>AI can make mistakes: check important facts against your material.</li>
      </ul>
      <div className="mt-5 flex gap-2">
        <Button onClick={() => void consent.agree()} disabled={consent.pending}>
          {consent.pending && <Spinner />}I agree, continue
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Not now</Link>
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">You can withdraw this in Settings → Data.</p>
    </div>
  );
}

function NotConfigured() {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border bg-card p-6">
      <Sparkles className="mb-3 size-8 text-muted-foreground" />
      <h2 className="text-lg font-semibold">The AI assistant isn&apos;t set up yet</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        This server has no AI provider key, so nothing can be sent or answered. The app owner can add an OpenAI or Google Gemini key (or a Vercel AI
        Gateway key) on the server to switch it on. Everything else in Pulsera works without it.
      </p>
    </div>
  );
}

export function AiPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const zone = useTimeZone();
  const status = useAiStatus();
  const consent = useAiConsent();

  const conversationId = params.get("c");
  const initialTool = params.get("tool");
  const [tool, setTool] = useState<AiToolId>(AI_TOOL_IDS.includes(initialTool as AiToolId) ? (initialTool as AiToolId) : "chat");
  const [selection, setSelection] = useState<Selection>(() => initialSelection(new URLSearchParams(params.toString())));
  const [live, setLive] = useState<LiveTurn | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const conversation = useConversation(conversationId);
  const messages = useMessages(conversationId);

  const openConversation = useCallback(
    (id: string | null) => {
      setHistoryOpen(false);
      if (!busy) setLive(null);
      router.replace(id ? `${pathname}?c=${id}` : pathname, { scroll: false });
    },
    [busy, pathname, router],
  );

  const refresh = useCallback(
    async (id: string | null) => {
      await queryClient.invalidateQueries({ queryKey: qk.conversations });
      if (id) await queryClient.invalidateQueries({ queryKey: qk.messages(id) });
    },
    [queryClient],
  );

  function handleError(error: unknown) {
    if (error instanceof AiRequestError) {
      if (error.code === "consent_required") void queryClient.invalidateQueries({ queryKey: qk.preferences });
      if (error.code === "not_configured") void status.refetch();
      toast.error(error.message);
    } else if (!(error instanceof DOMException && error.name === "AbortError")) {
      toast.error("Couldn't reach the AI. Check your connection and try again.");
    }
  }

  async function runText(body: Parameters<typeof streamChat>[0], question: string) {
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setLive({ question, answer: "", sources: [], skipped: [], privateSkipped: 0, status: "waiting" });
    let id = body.conversationId ?? null;
    let failed = false;
    try {
      const result = await streamChat(
        body,
        {
          onMeta: (meta) => {
            id = meta.conversationId;
            setLive((l) => (l ? { ...l, sources: meta.sources, skipped: meta.skipped, privateSkipped: meta.privateSkipped, status: "streaming" } : l));
            if (!body.conversationId) router.replace(`${pathname}?c=${meta.conversationId}`, { scroll: false });
          },
          onDelta: (text) => setLive((l) => (l ? { ...l, answer: l.answer + text } : l)),
        },
        controller.signal,
      );
      id = result.conversationId ?? id;
    } catch (error) {
      failed = true;
      handleError(error);
    } finally {
      // The server removes a new conversation whose first answer failed.
      if (failed && !body.conversationId) {
        router.replace(pathname, { scroll: false });
        id = null;
      }
      await refresh(id);
      setLive(null);
      setBusy(false);
      abortRef.current = null;
    }
  }

  async function runComposer(request: ComposerRequest) {
    const def = AI_TOOLS[request.tool];
    if (def.output === "structured") {
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      try {
        const response = await generateStructured(
          {
            tool: request.tool as "mcq" | "flashcards" | "practice_test" | "study_plan",
            topic: request.topic || null,
            count: request.count,
            difficulty: request.difficulty,
            selection,
            plan: request.plan,
          },
          controller.signal,
        );
        await refresh(response.conversationId);
        if (response.conversationId) router.replace(`${pathname}?c=${response.conversationId}`, { scroll: false });
        if (response.skipped.length) toast.message(`${response.skipped.length} item${response.skipped.length === 1 ? " was" : "s were"} left out (no readable text).`);
      } catch (error) {
        handleError(error);
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
      return;
    }

    let image: string | null = null;
    if (request.image) {
      try {
        image = await imageToDataUrl(request.image);
      } catch (error) {
        handleError(error);
        return;
      }
    }
    const question = request.tool === "chat" ? request.message : [def.label, request.topic, request.image?.name].filter(Boolean).join(" · ");
    await runText(
      { tool: request.tool, message: request.message || null, topic: request.topic || null, selection, image, imageName: request.image?.name ?? null },
      question,
    );
  }

  function stop() {
    abortRef.current?.abort();
  }

  const history = <HistoryList activeId={conversationId} onPick={openConversation} />;
  const context = (conversation.data?.context ?? {}) as { subjectId?: string | null; folderIds?: string[] };

  let body: React.ReactNode;
  if (status.isPending || consent.loading) {
    body = <Skeleton className="h-64 w-full" />;
  } else if (!status.data?.configured) {
    body = <NotConfigured />;
  } else if (!consent.consented) {
    body = <ConsentCard />;
  } else if (conversationId) {
    body = (
      <ConversationView
        title={conversation.data?.title ?? "AI answer"}
        messages={messages.data ?? []}
        loading={messages.isPending}
        live={live}
        busy={busy}
        subjectId={context.subjectId ?? conversation.data?.subject_id ?? null}
        folderId={context.folderIds?.length === 1 ? context.folderIds[0] : null}
        onSend={(text) => void runText({ conversationId, tool: "chat", message: text, selection }, text)}
        onStop={stop}
      />
    );
  } else if (live) {
    body = <ConversationView title="AI answer" messages={[]} loading={false} live={live} busy={busy} subjectId={selection.subjectId ?? null} folderId={null} onSend={() => undefined} onStop={stop} />;
  } else {
    body = (
      <Composer
        tool={tool}
        onToolChange={setTool}
        selection={selection}
        onSelectionChange={setSelection}
        today={todayKey(zone)}
        busy={busy}
        onRun={(r) => void runComposer(r)}
        onStop={stop}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader
        title={conversationId ? (conversation.data?.title ?? "AI Assistant") : "AI Assistant"}
        description={conversationId ? undefined : "Explain, summarise and quiz yourself from your own notes and PDFs."}
        actions={
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="lg:hidden">
                <History />
                History
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 p-4">
              <SheetHeader className="p-0">
                <SheetTitle>AI history</SheetTitle>
              </SheetHeader>
              {history}
            </SheetContent>
          </Sheet>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-20 max-h-[calc(100dvh-7rem)] overflow-hidden">{history}</div>
        </aside>
        <section className="flex min-w-0 flex-col">{body}</section>
      </div>
    </div>
  );
}
