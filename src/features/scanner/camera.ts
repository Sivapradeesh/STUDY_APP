"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "live"; stream: MediaStream; canSwitch: boolean }
  | { status: "error"; reason: "unsupported" | "insecure" | "denied" | "no-camera" | "busy" | "failed" };

export const CAMERA_MESSAGES: Record<Extract<CameraState, { status: "error" }>["reason"], string> = {
  unsupported: "This browser can't use the camera here. You can still take a photo with your camera app or import images.",
  insecure: "The camera only works on a secure (https) connection.",
  denied: "Camera access was blocked. Allow the camera for this site in your browser's settings (usually the icon next to the address), then try again.",
  "no-camera": "No camera was found on this device.",
  busy: "The camera is being used by another app. Close it and try again.",
  failed: "The camera couldn't be started. Try again, or import photos instead.",
};

function reasonFor(error: unknown): Extract<CameraState, { status: "error" }>["reason"] {
  const name = (error as DOMException)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no-camera";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "failed";
}

/** Rear camera when there is one. The camera is released on stop and on unmount. */
export function useCamera() {
  const [state, setState] = useState<CameraState>({ status: "idle" });
  const facing = useRef<"environment" | "user">("environment");
  const streamRef = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setState({ status: "idle" });
  }, []);

  const start = useCallback(async () => {
    if (!window.isSecureContext) return setState({ status: "error", reason: "insecure" });
    if (!navigator.mediaDevices?.getUserMedia) return setState({ status: "error", reason: "unsupported" });
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setState({ status: "starting" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facing.current }, width: { ideal: 3840 }, height: { ideal: 2160 } },
      });
      streamRef.current = stream;
      const cameras = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === "videoinput");
      setState({ status: "live", stream, canSwitch: cameras.length > 1 });
    } catch (error) {
      setState({ status: "error", reason: reasonFor(error) });
    }
  }, []);

  const switchCamera = useCallback(async () => {
    facing.current = facing.current === "environment" ? "user" : "environment";
    await start();
  }, [start]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  return { state, start, stop, switchCamera };
}

/** Grabs the current video frame at full resolution as a JPEG. */
export async function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  if (!canvas.width || !canvas.height) throw new Error("The camera isn't ready yet.");
  canvas.getContext("2d")!.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("The photo couldn't be taken.");
  return blob;
}
