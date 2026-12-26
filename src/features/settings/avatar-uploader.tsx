"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { useAvatarUrl } from "@/hooks/use-profile";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { initials } from "@/lib/utilities/format";
import { updateProfile, type Profile } from "@/services/profile";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const SIZE = 512;

/** Centre-crops to a square and scales to 512 px, so uploads stay small (the bucket allows 2 MB). */
async function toSquareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser couldn't process this image.");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  if (!blob) throw new Error("Your browser couldn't process this image.");
  return blob;
}

export function AvatarUploader({ profile }: { profile: Profile }) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const url = useAvatarUrl(profile);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);

  async function save(patch: Partial<Profile>, oldPath: string | null) {
    const supabase = getSupabase();
    const updated = await updateProfile(supabase, userId, patch);
    queryClient.setQueryData(qk.profile, updated);
    if (oldPath && oldPath !== updated.avatar_path) {
      // Best effort: a leftover file only costs storage, never exposes anything.
      await supabase.storage.from("avatars").remove([oldPath]);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return toast.error("Choose a JPG, PNG or WebP image.");
    if (file.size > MAX_INPUT_BYTES) return toast.error("Choose an image smaller than 15 MB.");
    setBusy("upload");
    try {
      const blob = await toSquareImage(file);
      const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
      const path = `${userId}/avatar-${Date.now()}.${extension}`;
      const { error } = await getSupabase().storage.from("avatars").upload(path, blob, {
        contentType: blob.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (error) throw error;
      await save({ avatar_path: path }, profile.avatar_path);
      toast.success("Photo updated");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy("remove");
    try {
      await save({ avatar_path: null, avatar_url: null }, profile.avatar_path);
      toast.success("Photo removed");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar className="size-20 text-xl">
        {url && <AvatarImage src={url} alt="" />}
        <AvatarFallback>{initials(profile.full_name)}</AvatarFallback>
      </Avatar>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept={ACCEPTED.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <Button variant="outline" onClick={() => input.current?.click()} disabled={busy !== null}>
          {busy === "upload" ? <Spinner /> : <Camera />} {url ? "Change photo" : "Upload photo"}
        </Button>
        {url && (
          <Button variant="ghost" onClick={remove} disabled={busy !== null}>
            {busy === "remove" ? <Spinner /> : <Trash2 />} Remove
          </Button>
        )}
      </div>
    </div>
  );
}
