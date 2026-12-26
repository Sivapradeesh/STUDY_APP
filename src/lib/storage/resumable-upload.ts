"use client";

import * as tus from "tus-js-client";

import { assertPublicEnv } from "@/lib/env";
import { getSupabase } from "@/lib/supabase/client";

/** Supabase requires exactly 6 MB chunks for resumable uploads. */
const CHUNK_SIZE = 6 * 1024 * 1024;

export type UploadHandle = { promise: Promise<void>; abort: () => void };

/**
 * Uploads a file to private Storage in 6 MB chunks with progress, retrying
 * dropped chunks. Nothing is remembered in the browser after it finishes.
 */
export function resumableUpload(
  bucket: string,
  path: string,
  file: Blob,
  contentType: string,
  onProgress?: (fraction: number) => void,
): UploadHandle {
  let upload: tus.Upload | null = null;
  let aborted = false;

  const promise = (async () => {
    const { supabaseUrl, supabasePublishableKey } = assertPublicEnv();
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Your session has ended. Please sign in again.");
    if (aborted) throw new DOMException("Upload cancelled", "AbortError");

    await new Promise<void>((resolve, reject) => {
      upload = new tus.Upload(file, {
        endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
        retryDelays: [0, 2000, 5000, 10000],
        headers: { authorization: `Bearer ${token}`, apikey: supabasePublishableKey, "x-upsert": "false" },
        uploadDataDuringCreation: true,
        storeFingerprintForResuming: false,
        removeFingerprintOnSuccess: true,
        chunkSize: CHUNK_SIZE,
        metadata: { bucketName: bucket, objectName: path, contentType, cacheControl: "3600" },
        onProgress: (sent, total) => onProgress?.(total ? sent / total : 0),
        onSuccess: () => resolve(),
        onError: (error) => reject(readableUploadError(error)),
      });
      upload.start();
    });
  })();

  return {
    promise,
    abort: () => {
      aborted = true;
      void upload?.abort(true);
    },
  };
}

function readableUploadError(error: Error): Error {
  const message = error.message || "";
  if (/413|too large|maximum allowed size/i.test(message)) return new Error("The file is larger than the 50 MB limit.");
  if (/415|mime type|not supported/i.test(message)) return new Error("This file type isn't allowed.");
  if (/401|403|unauthori[sz]ed|jwt/i.test(message)) return new Error("Your session has ended. Please sign in again.");
  if (/409|already exists/i.test(message)) return new Error("A file with this storage name already exists. Try again.");
  if (/network|failed to fetch|xhr/i.test(message)) return new Error("The upload was interrupted. Check your connection and try again.");
  return new Error("The upload failed. Try again.");
}
