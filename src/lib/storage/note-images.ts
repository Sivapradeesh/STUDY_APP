"use client";

import { getSupabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/supabase/errors";
import { noteAssetPath } from "@/services/notes";

export const NOTE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_SIDE = 2000;

/** Scales large photos down (longest side 2000 px) and re-encodes them as WebP. GIFs are kept as they are. */
async function prepare(file: File): Promise<{ blob: Blob; ext: string; type: string }> {
  if (file.type === "image/gif") return { blob: file, ext: "gif", type: file.type };
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1_500_000 && file.type === "image/webp") {
    bitmap.close();
    return { blob: file, ext: "webp", type: file.type };
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("Your browser couldn't process this image.");
  return { blob, ext: "webp", type: "image/webp" };
}

/** Uploads an image into the note's private folder and returns its storage path. */
export async function uploadNoteImage(userId: string, noteId: string, file: File): Promise<string> {
  if (!NOTE_IMAGE_TYPES.includes(file.type)) throw new Error("Choose a JPG, PNG, WebP or GIF image.");
  if (file.size > MAX_INPUT_BYTES) throw new Error("Choose an image smaller than 20 MB.");
  const { blob, ext, type } = await prepare(file);
  const path = noteAssetPath(userId, noteId, ext);
  const { error } = await getSupabase().storage.from("note-assets").upload(path, blob, { contentType: type, upsert: false });
  if (error) throw toAppError(error);
  return path;
}

/** Uploads a flashcard image into the deck's folder: <user>/flashcards/<deck>/<file>. */
export async function uploadCardImage(userId: string, deckId: string, file: File): Promise<string> {
  if (!NOTE_IMAGE_TYPES.includes(file.type)) throw new Error("Choose a JPG, PNG, WebP or GIF image.");
  if (file.size > MAX_INPUT_BYTES) throw new Error("Choose an image smaller than 20 MB.");
  const { blob, ext, type } = await prepare(file);
  const path = `${userId}/flashcards/${deckId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await getSupabase().storage.from("note-assets").upload(path, blob, { contentType: type, upsert: false });
  if (error) throw toAppError(error);
  return path;
}

/** Removes uploaded images that ended up unused (for example when saving the card failed). */
export async function removeNoteAssets(paths: string[]) {
  if (paths.length) await getSupabase().storage.from("note-assets").remove(paths);
}

const urlCache = new Map<string, { url: string; expires: number }>();

/** A short-lived link to a private note image (the bucket is never public). */
export async function noteImageUrl(path: string): Promise<string> {
  const cached = urlCache.get(path);
  if (cached && cached.expires > Date.now() + 60_000) return cached.url;
  const { data, error } = await getSupabase().storage.from("note-assets").createSignedUrl(path, 3600);
  if (error || !data) throw toAppError(error ?? new Error("Couldn't load the image."));
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + 3600_000 });
  return data.signedUrl;
}
