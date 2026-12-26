"use client";

import { CheckCircle2, ServerCog, Trash2, XCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { documentHref } from "@/features/documents/document-actions";
import { useConvertStatus } from "@/features/documents/document-viewer";
import { useConversions, useDeleteConversion, useDocument } from "@/features/documents/hooks";
import { relativeTime } from "@/features/notes/note-card";
import { useNow } from "@/hooks/use-now";
import { formatBytes } from "@/lib/utilities/format";
import { PDF_TOOLS, SERVER_TOOLS, TOOL_GROUPS, getTool, toolHref } from "./registry";

export function PdfToolsPage() {
  const documentId = useSearchParams().get("document");
  const doc = useDocument(documentId);
  const status = useConvertStatus();
  const picked = doc.data?.document;
  // With a document chosen, only tools that take that kind of file are offered.
  const fits = (input: string) =>
    !picked ||
    (picked.kind === "pdf" && (input === "pdf" || input === "pdfs" || input === "pdf-server")) ||
    (picked.kind === "image" && input === "images") ||
    (["word", "presentation", "spreadsheet"].includes(picked.kind) && input === "office");

  return (
    <div>
      <PageHeader title="PDF tools" description="Everything runs on your device unless it says otherwise. Nothing is uploaded until you choose to save." />
      {picked && (
        <div className="bg-primary/8 mb-5 flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-sm">
          Working with <span className="font-medium">{picked.name}</span>. Choose a tool.
          <Button variant="ghost" size="sm" className="ml-auto" asChild>
            <Link href="/pdf-tools">Show all tools</Link>
          </Button>
        </div>
      )}
      <div className="grid gap-8">
        {TOOL_GROUPS.map((group) => {
          const tools = PDF_TOOLS.filter((t) => t.group === group.id && fits(t.input));
          if (!tools.length) return null;
          return (
            <section key={group.id} aria-labelledby={`group-${group.id}`}>
              <h2 id={`group-${group.id}`} className="text-muted-foreground mb-3 text-sm font-semibold tracking-wide uppercase">
                {group.title}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {tools.map((tool) => {
                  const server = tool.id in SERVER_TOOLS;
                  const available = !server || (status?.configured && status.targets.includes(SERVER_TOOLS[tool.id]));
                  return (
                    <Link key={tool.id} href={toolHref(tool.id, picked?.id)} className="bg-card hover:border-primary/50 group flex gap-3 rounded-xl border p-4 transition-colors">
                      <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                        <tool.icon className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {tool.title}
                          {server && status && (
                            <Badge variant={available ? "secondary" : "outline"} className="text-[10px]">
                              <ServerCog className="size-3" /> {available ? "Server" : "Needs setup"}
                            </Badge>
                          )}
                        </p>
                        <p className="text-muted-foreground mt-0.5 text-sm">{tool.description}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
        <History />
      </div>
    </div>
  );
}

function History() {
  const history = useConversions();
  const remove = useDeleteConversion();
  const now = useNow();
  const rows = history.data ?? [];
  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading" className="text-muted-foreground mb-3 text-sm font-semibold tracking-wide uppercase">
        Recent activity
      </h2>
      {history.isPending ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">Tools you use show up here.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {rows.map((row) => {
            const tool = getTool(row.operation.replace(/_/g, "-")) ?? PDF_TOOLS.find((t) => t.operation === row.operation);
            return (
              <li key={row.id} className="flex items-center gap-3 px-3 py-2.5">
                {row.status === "completed" ? <CheckCircle2 className="text-primary size-4 shrink-0" aria-label="Completed" /> : <XCircle className="text-destructive size-4 shrink-0" aria-label="Failed" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    <span className="font-medium">{tool?.title ?? row.operation}</span>
                    <span className="text-muted-foreground"> · {row.input_names.slice(0, 3).join(", ")}{row.input_names.length > 3 ? ` +${row.input_names.length - 3}` : ""}</span>
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {row.status === "failed"
                      ? row.error_message
                      : [row.output_name, row.output_size_bytes != null ? formatBytes(row.output_size_bytes) : null, row.provider === "server" ? "on the server" : null].filter(Boolean).join(" · ")}
                    {" · "}
                    {relativeTime(row.created_at, now)}
                  </p>
                </div>
                {row.output_document_id && (
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={documentHref(row.output_document_id)}>Open</Link>
                  </Button>
                )}
                <Button variant="ghost" size="icon-sm" onClick={() => remove.mutate(row.id)} aria-label="Remove from history">
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
