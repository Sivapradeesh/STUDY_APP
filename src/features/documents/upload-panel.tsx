"use client";

import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Copy, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { formatBytes } from "@/lib/utilities/format";
import { documentHref } from "./document-actions";
import { useRefreshOnUpload } from "./hooks";
import { cancelUpload, clearFinishedUploads, retryUpload, uploadDuplicateAnyway, useUploadQueue, type UploadItem } from "./upload-queue";

/** Floating upload progress, visible on every page while files upload. Mounted once in the app shell. */
export function UploadPanel() {
  useRefreshOnUpload();
  const items = useUploadQueue((s) => s.items);
  const [collapsed, setCollapsed] = useState(false);
  const active = items.filter((i) => ["queued", "checking", "uploading"].includes(i.status)).length;
  const waiting = items.filter((i) => i.status === "duplicate").length;

  // Leaving the page would stop the uploads.
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  if (items.length === 0) return null;
  const done = items.filter((i) => i.status === "done").length;
  const title = active ? `Uploading ${active} ${active === 1 ? "file" : "files"}` : waiting ? "Waiting for you" : `${done} ${done === 1 ? "upload" : "uploads"} finished`;

  return (
    <div
      className="bg-popover text-popover-foreground fixed right-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] z-50 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border shadow-lg md:right-5 md:bottom-5"
      role="region"
      aria-label="Uploads"
    >
      <div className="flex items-center gap-2 border-b px-3 py-2">
        {active ? <Spinner className="size-4" /> : waiting ? <AlertTriangle className="size-4 text-amber-500" /> : <CheckCircle2 className="text-primary size-4" />}
        <p className="flex-1 text-sm font-medium" aria-live="polite">
          {title}
        </p>
        <Button variant="ghost" size="icon-sm" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? "Show uploads" : "Hide uploads"}>
          {collapsed ? <ChevronUp /> : <ChevronDown />}
        </Button>
        {!active && (
          <Button variant="ghost" size="icon-sm" onClick={clearFinishedUploads} aria-label="Close">
            <X />
          </Button>
        )}
      </div>
      {!collapsed && (
        <ul className="max-h-72 divide-y overflow-auto">
          {items.map((item) => (
            <UploadRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

function UploadRow({ item }: { item: UploadItem }) {
  return (
    <li className="px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {item.status === "done" && item.document ? (
            <Link href={documentHref(item.document.id)} className="block truncate text-sm hover:underline">
              {item.document.name}
            </Link>
          ) : (
            <p className="truncate text-sm">{item.name}</p>
          )}
          <p className="text-muted-foreground text-xs">
            {item.status === "queued" && `Waiting · ${formatBytes(item.size)}`}
            {item.status === "checking" && "Checking the file…"}
            {item.status === "uploading" && `${Math.round(item.progress * 100)}% of ${formatBytes(item.size)}`}
            {item.status === "done" && "Uploaded"}
            {item.status === "cancelled" && "Cancelled"}
          </p>
        </div>
        {(item.status === "queued" || item.status === "checking" || item.status === "uploading") && (
          <Button variant="ghost" size="icon-sm" onClick={() => cancelUpload(item.id)} aria-label={`Cancel ${item.name}`}>
            <X />
          </Button>
        )}
        {item.status === "done" && <CheckCircle2 className="text-primary size-4" aria-hidden />}
      </div>
      {item.status === "uploading" && <Progress value={item.progress * 100} className="mt-1.5 h-1" />}
      {item.status === "error" && (
        <div className="mt-1 flex items-start gap-2">
          <p className="text-destructive flex-1 text-xs">{item.error}</p>
          <Button variant="outline" size="sm" className="h-7" onClick={() => retryUpload(item.id)}>
            <RotateCcw /> Retry
          </Button>
        </div>
      )}
      {item.status === "duplicate" && item.duplicateOf && (
        <div className="mt-1 grid gap-1.5">
          <p className="text-xs">
            <Copy className="mr-1 inline size-3" />
            You already have this exact file{item.duplicateOf.inTrash ? " in the recycle bin" : ""}: “{item.duplicateOf.name}”.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-7" onClick={() => cancelUpload(item.id)}>
              Skip
            </Button>
            <Button size="sm" className="h-7" onClick={() => uploadDuplicateAnyway(item.id)}>
              Upload anyway
            </Button>
            {!item.duplicateOf.inTrash && (
              <Button size="sm" variant="ghost" className="h-7" asChild>
                <Link href={documentHref(item.duplicateOf.id)}>Open it</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
