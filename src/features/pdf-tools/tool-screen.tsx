"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useDocument } from "@/features/documents/hooks";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { errorMessage } from "@/lib/supabase/errors";
import { AnnotateTool } from "./annotate-tool";
import { ConvertTool } from "./convert-tool";
import { CompressTool, ImagesToPdfTool, MergeTool, PageNumbersTool, PdfToImagesTool, PdfToTextTool, SplitTool, WatermarkTool } from "./form-tools";
import { PageOrganizerTool } from "./page-organizer";
import { getTool } from "./registry";
import { sourceFromDocument, type SourceFile, type ToolProps } from "./source-files";

const SCREENS: Record<string, ComponentType<ToolProps>> = {
  "images-to-pdf": ImagesToPdfTool,
  merge: MergeTool,
  split: SplitTool,
  organize: PageOrganizerTool,
  rotate: PageOrganizerTool,
  "delete-pages": PageOrganizerTool,
  extract: PageOrganizerTool,
  compress: CompressTool,
  watermark: WatermarkTool,
  "page-numbers": PageNumbersTool,
  annotate: AnnotateTool,
  "pdf-to-images": PdfToImagesTool,
  "pdf-to-text": PdfToTextTool,
  "office-to-pdf": ConvertTool,
  "pdf-to-word": ConvertTool,
  "pdf-to-powerpoint": ConvertTool,
};

export function ToolScreen({ toolId }: { toolId: string }) {
  const tool = getTool(toolId);
  useDocumentTitle(tool?.title);
  const documentId = useSearchParams().get("document");
  const doc = useDocument(documentId);
  const [ready, setReady] = useState<{ files: SourceFile[] } | null>(documentId ? null : { files: [] });

  // A preselected document is downloaded before the tool mounts, then given to it once.
  useEffect(() => {
    if (!documentId || !doc.data) return;
    const found = doc.data.document;
    if (!found) {
      queueMicrotask(() => setReady({ files: [] }));
      return;
    }
    let cancelled = false;
    sourceFromDocument(found)
      .then((file) => {
        if (cancelled) return;
        setReady({ files: [file] });
      })
      .catch((error) => {
        if (cancelled) return;
        toast.error(errorMessage(error));
        setReady({ files: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, doc.data]);

  if (!tool) return null;
  const Screen = SCREENS[tool.id];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-start gap-3">
        <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
          <Link href="/pdf-tools" aria-label="All PDF tools">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <tool.icon className="size-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">{tool.title}</h1>
          <p className="text-muted-foreground text-sm">{tool.description}</p>
        </div>
      </div>
      {ready ? <Screen tool={tool} initial={ready.files} /> : <p className="text-muted-foreground text-sm">Opening the document…</p>}
    </div>
  );
}

