"use client";

import { useQuery } from "@tanstack/react-query";
import { ImageIcon, ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { qk } from "@/lib/query-keys";
import { NOTE_IMAGE_TYPES, noteImageUrl, removeNoteAssets, uploadCardImage } from "@/lib/storage/note-images";
import { cn } from "@/lib/utils";
import { LIMITS, type CardInput, type Flashcard } from "@/services/revision";

/** An image slot: a saved image (path), a newly chosen file, or nothing. */
type ImageValue = { path: string | null; file: File | null };

export type CardDraft = { front: string; back: string; explanation: string; frontImage: ImageValue; backImage: ImageValue };

const NO_IMAGE: ImageValue = { path: null, file: null };

export function emptyDraft(): CardDraft {
  return { front: "", back: "", explanation: "", frontImage: NO_IMAGE, backImage: NO_IMAGE };
}

export function draftFromCard(card: Flashcard): CardDraft {
  return {
    front: card.front,
    back: card.back,
    explanation: card.explanation ?? "",
    frontImage: { path: card.front_image_path, file: null },
    backImage: { path: card.back_image_path, file: null },
  };
}

/**
 * Uploads newly chosen images and returns the card's fields ready to save.
 * `uploaded` lists the new files, so they can be removed if saving fails.
 */
export async function draftToCard(userId: string, deckId: string, draft: CardDraft): Promise<{ card: CardInput; uploaded: string[] }> {
  const uploaded: string[] = [];
  async function resolve(value: ImageValue) {
    if (!value.file) return value.path;
    const path = await uploadCardImage(userId, deckId, value.file);
    uploaded.push(path);
    return path;
  }
  try {
    const front_image_path = await resolve(draft.frontImage);
    const back_image_path = await resolve(draft.backImage);
    return {
      card: { front: draft.front.trim(), back: draft.back.trim(), explanation: draft.explanation.trim() || null, front_image_path, back_image_path },
      uploaded,
    };
  } catch (error) {
    await removeNoteAssets(uploaded).catch(() => undefined);
    throw error;
  }
}

export { removeNoteAssets };

export function CardFields({ draft, onChange, idPrefix, autoFocus }: { draft: CardDraft; onChange: (draft: CardDraft) => void; idPrefix: string; autoFocus?: boolean }) {
  const set = (patch: Partial<CardDraft>) => onChange({ ...draft, ...patch });
  return (
    <div className="grid gap-4">
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={`${idPrefix}-front`}>Front</FieldLabel>
          <ImageButton value={draft.frontImage} onChange={(frontImage) => set({ frontImage })} side="front" />
        </div>
        <Textarea id={`${idPrefix}-front`} rows={2} maxLength={LIMITS.front} value={draft.front} onChange={(e) => set({ front: e.target.value })} placeholder="Question or term" autoFocus={autoFocus} />
        <ImagePreview value={draft.frontImage} onRemove={() => set({ frontImage: NO_IMAGE })} alt="Front image" />
      </Field>
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={`${idPrefix}-back`}>Back</FieldLabel>
          <ImageButton value={draft.backImage} onChange={(backImage) => set({ backImage })} side="back" />
        </div>
        <Textarea id={`${idPrefix}-back`} rows={3} maxLength={LIMITS.back} value={draft.back} onChange={(e) => set({ back: e.target.value })} placeholder="Answer" />
        <ImagePreview value={draft.backImage} onRemove={() => set({ backImage: NO_IMAGE })} alt="Back image" />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-explanation`}>
          Explanation <span className="font-normal text-muted-foreground">(optional)</span>
        </FieldLabel>
        <Textarea
          id={`${idPrefix}-explanation`}
          rows={2}
          maxLength={LIMITS.explanation}
          value={draft.explanation}
          onChange={(e) => set({ explanation: e.target.value })}
          placeholder="Why the answer is right, a worked step or a memory trick"
        />
        <FieldDescription>Shown after you reveal the answer.</FieldDescription>
      </Field>
    </div>
  );
}

function ImageButton({ value, onChange, side }: { value: ImageValue; onChange: (value: ImageValue) => void; side: "front" | "back" }) {
  const input = useRef<HTMLInputElement>(null);
  const has = !!(value.file || value.path);
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => input.current?.click()}>
        <ImagePlus /> {has ? "Replace image" : "Add image"}
      </Button>
      <input
        ref={input}
        type="file"
        accept={NOTE_IMAGE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-label={`Image for the ${side} of the card`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (!NOTE_IMAGE_TYPES.includes(file.type)) return void toast.error("Choose a JPG, PNG, WebP or GIF image.");
          if (file.size > 20 * 1024 * 1024) return void toast.error("Choose an image smaller than 20 MB.");
          onChange({ path: null, file });
        }}
      />
    </>
  );
}

function ImagePreview({ value, onRemove, alt }: { value: ImageValue; onRemove: () => void; alt: string }) {
  if (!value.file && !value.path) return null;
  // The outer div fills the field's width (fields stretch their children); the inner one hugs the image.
  return (
    <div>
      <div className="relative w-fit">
        {value.file ? <FileImage file={value.file} alt={alt} /> : <CardImage path={value.path!} alt={alt} className="max-h-40" />}
        <Button type="button" variant="secondary" size="icon" className="absolute top-1 right-1 size-7 rounded-full shadow" onClick={onRemove} aria-label={`Remove ${alt.toLowerCase()}`}>
          <X />
        </Button>
      </div>
    </div>
  );
}

function FileImage({ file, alt }: { file: File; alt: string }) {
  const [url, setUrl] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    queueMicrotask(() => setUrl({ file, url: next }));
    return () => URL.revokeObjectURL(next);
  }, [file]);
  if (!url || url.file !== file) return <Skeleton className="h-28 w-40 rounded-lg" />;
  // eslint-disable-next-line @next/next/no-img-element -- a local preview of a file the user just picked
  return <img src={url.url} alt={alt} className="max-h-40 rounded-lg border object-contain" />;
}

/** A private card image, shown through a short-lived signed link. */
export function CardImage({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const url = useQuery({ queryKey: qk.signedUrl("note-assets", path), queryFn: () => noteImageUrl(path), staleTime: 50 * 60_000 });
  if (url.isPending) return <Skeleton className={cn("h-28 w-40 rounded-lg", className)} />;
  if (url.isError)
    return (
      <span className={cn("flex h-20 w-40 items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs text-muted-foreground", className)}>
        <ImageIcon className="size-4" aria-hidden /> Image unavailable
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element -- private, signed, short-lived URL
  return <img src={url.data} alt={alt} className={cn("rounded-lg border object-contain", className)} />;
}
