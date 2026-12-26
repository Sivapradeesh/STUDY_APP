"use client";

import { Check, Copy, Link2, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { localDb } from "@/lib/offline/db";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { downloadObject, signedUrl, type DocumentSummary } from "@/services/documents";

const EXPIRY = [
  { value: "3600", label: "1 hour" },
  { value: "86400", label: "1 day" },
  { value: "604800", label: "7 days" },
];

const noop = () => () => undefined;
const canShareFilesNow = () => typeof navigator !== "undefined" && typeof navigator.canShare === "function" && typeof navigator.share === "function";

async function fileFor(doc: DocumentSummary): Promise<File> {
  const local = await localDb.files.get(doc.id).catch(() => undefined);
  const blob = local?.blob ?? (await downloadObject(getSupabase(), doc.storage_path));
  return new File([blob], doc.name, { type: doc.mime_type });
}

export function ShareDialog({ doc, open, onOpenChange }: { doc: DocumentSummary | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">{open && doc && <ShareBody key={doc.id} doc={doc} />}</DialogContent>
    </Dialog>
  );
}

function ShareBody({ doc }: { doc: DocumentSummary }) {
  const canShare = useSyncExternalStore(noop, canShareFilesNow, () => false);
  const [expiry, setExpiry] = useState("86400");
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState<"share" | "link" | null>(null);
  const [copied, setCopied] = useState(false);

  async function shareFile() {
    setBusy("share");
    try {
      const file = await fileFor(doc);
      if (!navigator.canShare({ files: [file] })) {
        toast.error("This browser can't share this kind of file. Create a link instead.");
        return;
      }
      await navigator.share({ files: [file], title: doc.name });
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function createLink() {
    setBusy("link");
    try {
      setLink(await signedUrl(getSupabase(), doc.storage_path, Number(expiry), doc.name));
      setCopied(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Share “{doc.name}”</DialogTitle>
        <DialogDescription>Your files are private. Sharing sends a copy or a temporary link that you choose to give out.</DialogDescription>
      </DialogHeader>
      <div className="mt-2 grid gap-5">
        {canShare && (
          <div className="grid gap-2">
            <Button variant="outline" onClick={() => void shareFile()} disabled={!!busy} className="justify-start">
              {busy === "share" ? <Spinner /> : <Share2 />} Send the file with another app
            </Button>
            <p className="text-muted-foreground text-xs">Opens your device&apos;s share menu (WhatsApp, email, Drive…).</p>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="share-expiry">Temporary download link</Label>
          <div className="flex gap-2">
            <Select
              value={expiry}
              onValueChange={(v) => {
                setExpiry(v);
                setLink(null);
              }}
            >
              <SelectTrigger id="share-expiry" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPIRY.map((e) => (
                  <SelectItem key={e.value} value={e.value}>
                    {e.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={() => void createLink()} disabled={!!busy} className="flex-1">
              {busy === "link" ? <Spinner /> : <Link2 />} Create link
            </Button>
          </div>
          {link && (
            <div className="flex gap-2">
              <Input value={link} readOnly onFocus={(e) => e.currentTarget.select()} aria-label="Share link" className="font-mono text-xs" />
              <Button variant="outline" size="icon" onClick={() => void copy()} aria-label="Copy link">
                {copied ? <Check /> : <Copy />}
              </Button>
            </div>
          )}
          <Alert>
            <AlertDescription className="text-xs">
              Anyone who has the link can download this file until it expires. A link can&apos;t be cancelled early, so only share it with people you trust.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    </>
  );
}
