"use client";

import {
  CloudDownload,
  Download,
  EllipsisVertical,
  FileStack,
  FolderInput,
  HardDriveDownload,
  PencilLine,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { features } from "@/config/features";
import { relativeTime } from "@/features/notes/note-card";
import { useNow } from "@/hooks/use-now";
import { kindLabel } from "@/lib/files/file-types";
import { formatBytes } from "@/lib/utilities/format";
import type { DocumentSummary } from "@/services/documents";
import { documentHref, type DocumentActions } from "./document-actions";
import { DocumentIcon } from "./document-icon";

export function DocumentMenuItems({ doc, actions, offline, onOpenTools }: { doc: DocumentSummary; actions: DocumentActions; offline?: boolean; onOpenTools?: boolean }) {
  const kept = actions.isOffline(doc);
  return (
    <>
      <DropdownMenuItem onSelect={() => actions.download(doc)} disabled={offline && !kept}>
        <Download /> Download
      </DropdownMenuItem>
      {!offline && (
        <>
          <DropdownMenuItem onSelect={() => actions.share(doc)}>
            <Share2 /> Share
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.toggleOffline(doc)}>
            {kept ? <HardDriveDownload /> : <CloudDownload />} {kept ? "Remove offline copy" : "Keep offline on this device"}
          </DropdownMenuItem>
          {onOpenTools !== false && features.pdfTools && (doc.kind === "pdf" || doc.kind === "image") && (
            <DropdownMenuItem asChild>
              <Link href={`/pdf-tools?document=${doc.id}`}>
                <FileStack /> Open in PDF tools
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => actions.favorite(doc)}>
            <Star /> {doc.is_favorite ? "Remove from favourites" : "Add to favourites"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.rename(doc)}>
            <PencilLine /> Rename
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.move(doc)}>
            <FolderInput /> Move
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => actions.trash(doc)}>
            <Trash2 /> Move to recycle bin
          </DropdownMenuItem>
        </>
      )}
    </>
  );
}

export function DocumentCard({
  doc,
  location,
  actions,
  offline,
  dateField = "created_at",
}: {
  doc: DocumentSummary;
  location?: string | null;
  actions: DocumentActions;
  offline?: boolean;
  dateField?: "created_at" | "last_opened_at";
}) {
  const now = useNow();
  const date = dateField === "last_opened_at" ? doc.last_opened_at ?? doc.created_at : doc.created_at;
  const kept = actions.isOffline(doc);
  const detail = [location, formatBytes(doc.size_bytes), doc.page_count ? `${doc.page_count} ${doc.page_count === 1 ? "page" : "pages"}` : kindLabel(doc.kind), relativeTime(date, now)]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="group bg-card hover:border-primary/40 relative flex items-start gap-3 rounded-xl border p-3 transition-colors">
      <DocumentIcon kind={doc.kind} />
      <div className="min-w-0 flex-1">
        <Link href={documentHref(doc.id)} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
          <h3 className="truncate text-sm font-medium" title={doc.name}>
            {doc.name}
          </h3>
        </Link>
        <p className="text-muted-foreground mt-0.5 truncate text-xs">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1 pt-0.5">
        {kept && <HardDriveDownload className="text-primary size-4" aria-label="Available offline" />}
        {doc.is_favorite && <Star className="size-4 fill-amber-400 text-amber-400" aria-label="Favourite" />}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="relative z-10 -mr-1 shrink-0" aria-label={`Options for ${doc.name}`}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DocumentMenuItems doc={doc} actions={actions} offline={offline} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
