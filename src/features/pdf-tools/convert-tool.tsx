"use client";

import { ExternalLink, ServerCog } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { documentHref } from "@/features/documents/document-actions";
import { useConvertStatus } from "@/features/documents/document-viewer";
import { PDF_ACCEPT, extensionOf } from "@/lib/files/file-types";
import { qk } from "@/lib/query-keys";
import { resumableUpload } from "@/lib/storage/resumable-upload";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { DOCUMENTS_BUCKET } from "@/services/documents";
import { SERVER_TOOLS } from "./registry";
import { FilePicker, SourceList, NO_FILES, type SourceFile, type ToolProps } from "./source-files";

const OFFICE_ACCEPT = ".doc,.docx,.ppt,.pptx,.xls,.xlsx";

export function ConvertTool({ tool, initial = NO_FILES }: ToolProps) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const target = SERVER_TOOLS[tool.id];
  const status = useConvertStatus();
  const [files, setFiles] = useState<SourceFile[]>(initial);
  const [destination, setDestination] = useState<Destination>({ subjectId: null, folderId: null });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; name: string } | null>(null);
  const office = tool.input === "office";

  if (!status) return <Skeleton className="h-40 rounded-xl" />;
  if (!status.configured || !status.targets.includes(target)) {
    return (
      <Alert>
        <ServerCog />
        <AlertTitle>This conversion isn&apos;t set up yet</AlertTitle>
        <AlertDescription>
          <p>
            {office ? "Turning Word, PowerPoint and Excel files into PDF" : `Turning a PDF into ${target === "docx" ? "Word" : "PowerPoint"}`} needs a conversion service running on the server, which a browser can&apos;t do on its own.
            {status.configured && !status.targets.includes(target) ? " The service set up here only converts Office files to PDF." : ""}
          </p>
          <p className="mt-2">
            The site owner can add one in the server settings: {office ? "a Gotenberg (LibreOffice) server or a CloudConvert key" : "a CloudConvert key"}. Until then, you can open the file in Word, PowerPoint, Google Docs or LibreOffice and use “Save as PDF” there.
          </p>
        </AlertDescription>
      </Alert>
    );
  }

  async function convert() {
    const file = files[0];
    setBusy(true);
    let tmpPath: string | null = null;
    try {
      const supabase = getSupabase();
      if (!file.document) {
        // Files from the device go to a private temporary spot; the server deletes it after converting.
        tmpPath = `${userId}/tmp/${crypto.randomUUID()}.${extensionOf(file.name) || "bin"}`;
        await resumableUpload(DOCUMENTS_BUCKET, tmpPath, file.blob, file.blob.type || "application/octet-stream").promise;
      }
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ documentId: file.document?.id, tmpPath, name: file.name, target, subjectId: destination.subjectId, folderId: destination.folderId }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string; document?: { id: string; name: string } };
      if (!response.ok || !body.document) throw new Error(body.error ?? "The conversion failed.");
      setDone(body.document);
      toast.success("Converted and saved to Documents");
      void queryClient.invalidateQueries({ queryKey: qk.documents });
      void queryClient.invalidateQueries({ queryKey: qk.storageUsage });
    } catch (error) {
      toast.error(errorMessage(error));
      if (tmpPath) void getSupabase().storage.from(DOCUMENTS_BUCKET).remove([tmpPath]).catch(() => undefined);
    } finally {
      void queryClient.invalidateQueries({ queryKey: qk.conversions });
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="bg-card grid gap-3 rounded-xl border p-5">
        <p className="font-medium">{done.name} is ready</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={documentHref(done.id)}>
              <ExternalLink /> Open
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDone(null);
              setFiles([]);
            }}
          >
            Convert another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {files.length === 0 ? (
        <FilePicker
          accept={office ? OFFICE_ACCEPT : PDF_ACCEPT}
          kinds={office ? ["word", "presentation", "spreadsheet"] : ["pdf"]}
          multiple={false}
          label={office ? "Choose a Word, PowerPoint or Excel file" : "Choose a PDF"}
          hint="Up to 50 MB"
          onAdd={(f) => {
            setFiles(f.slice(0, 1));
            const doc = f[0]?.document;
            if (doc) setDestination({ subjectId: doc.subject_id, folderId: doc.folder_id });
          }}
        />
      ) : (
        <SourceList files={files} onChange={setFiles} reorderable={false} />
      )}
      {files.length > 0 && (
        <div className="bg-card grid gap-4 rounded-xl border p-4 sm:p-5">
          <p className="text-sm font-medium">Save the result to</p>
          <DestinationSelect value={destination} onChange={setDestination} idPrefix="convert" />
          <p className="text-muted-foreground text-xs">
            The file is sent to the conversion service ({status.provider === "cloudconvert" ? "CloudConvert" : "the site's converter"}) only to convert it. Layout is kept as closely as the converter allows, but complex pages may look slightly different.
          </p>
          <div>
            <Button size="lg" onClick={() => void convert()} disabled={busy}>
              {busy && <Spinner />} {busy ? "Converting…" : `Convert to ${target.toUpperCase()}`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
