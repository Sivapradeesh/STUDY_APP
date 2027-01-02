"use client";

import fixWebmDuration from "fix-webm-duration";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type RecorderStatus = "idle" | "starting" | "recording" | "paused" | "stopped";
export type Recording = { blob: Blob; mime: string; ext: string; durationMs: number };

/** Speech needs little bandwidth: about 22 MB an hour, so long lectures stay under the 50 MB file limit. */
const BITS_PER_SECOND = 48_000;
const MAX_BYTES = 48 * 1024 * 1024;
const MAX_MS = 3 * 60 * 60 * 1000;

const CANDIDATES = [
  { mime: "audio/webm;codecs=opus", base: "audio/webm", ext: "webm" },
  { mime: "audio/mp4", base: "audio/mp4", ext: "m4a" },
  { mime: "audio/ogg;codecs=opus", base: "audio/ogg", ext: "ogg" },
  { mime: "audio/webm", base: "audio/webm", ext: "webm" },
];

function pickFormat() {
  if (typeof MediaRecorder === "undefined") return null;
  return CANDIDATES.find((c) => MediaRecorder.isTypeSupported(c.mime)) ?? null;
}

const noopSubscribe = () => () => undefined;

export function useRecordingSupported(): boolean {
  return useSyncExternalStore(noopSubscribe, () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && pickFormat() !== null, () => false);
}

function micError(error: unknown): string {
  const name = (error as DOMException)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access was blocked. Allow it in your browser's site settings, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Connect one and try again.";
  if (name === "NotReadableError") return "The microphone is being used by another app.";
  return "Recording couldn't start in this browser.";
}

type WakeLock = { release: () => Promise<void> };

export function useRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [level, setLevel] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Recording | null>(null);
  const [limitReached, setLimitReached] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bytesRef = useRef(0);
  const clockRef = useRef({ total: 0, since: 0 });
  const frameRef = useRef(0);
  const tickRef = useRef(0);
  const wakeRef = useRef<WakeLock | null>(null);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    window.clearInterval(tickRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioRef.current?.close().catch(() => undefined);
    audioRef.current = null;
    void wakeRef.current?.release().catch(() => undefined);
    wakeRef.current = null;
    setLevel(0);
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    if (clockRef.current.since) {
      clockRef.current.total += performance.now() - clockRef.current.since;
      clockRef.current.since = 0;
    }
    recorder.stop();
  }, []);

  const start = useCallback(async () => {
    const format = pickFormat();
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't record audio. Try a recent Chrome, Edge, Firefox or Safari.");
      return;
    }
    setError(null);
    setResult(null);
    setLimitReached(false);
    setStatus("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      setError(micError(e));
      setStatus("idle");
      return;
    }
    streamRef.current = stream;
    chunksRef.current = [];
    bytesRef.current = 0;
    setBytes(0);

    const recorder = new MediaRecorder(stream, { mimeType: format.mime, audioBitsPerSecond: BITS_PER_SECOND });
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (!event.data.size) return;
      chunksRef.current.push(event.data);
      bytesRef.current += event.data.size;
      setBytes(bytesRef.current);
      if (bytesRef.current >= MAX_BYTES) {
        setLimitReached(true);
        stop();
      }
    };
    recorder.onstop = async () => {
      const raw = new Blob(chunksRef.current, { type: format.base });
      chunksRef.current = [];
      recorderRef.current = null;
      cleanup();
      const durationMs = Math.round(clockRef.current.total);
      // Chrome writes WebM without a length, which breaks seeking; add it to the file.
      let blob = raw;
      if (format.ext === "webm" && raw.size) {
        blob = await fixWebmDuration(raw, durationMs, { logger: false }).catch(() => raw);
      }
      setElapsedMs(durationMs);
      setResult(blob.size ? { blob, mime: format.base, ext: format.ext, durationMs } : null);
      if (!blob.size) setError("Nothing was recorded. Check the microphone and try again.");
      setStatus(blob.size ? "stopped" : "idle");
    };
    recorder.onerror = () => {
      setError("Recording stopped because of a microphone error. What was recorded so far is kept.");
      stop();
    };

    // Level meter from the live input.
    try {
      const context = new AudioContext();
      audioRef.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      const draw = (time: number) => {
        frameRef.current = requestAnimationFrame(draw);
        if (time - last < 80) return;
        last = time;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 3));
      };
      frameRef.current = requestAnimationFrame(draw);
    } catch {
      // The meter is a nicety; recording works without it.
    }

    // Keeps a phone's screen on so recording isn't cut off.
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLock> } };
      wakeRef.current = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      // Not supported or not allowed: recording still works while the screen is on.
    }

    clockRef.current = { total: 0, since: performance.now() };
    setElapsedMs(0);
    tickRef.current = window.setInterval(() => {
      const clock = clockRef.current;
      const now = clock.total + (clock.since ? performance.now() - clock.since : 0);
      setElapsedMs(now);
      if (now >= MAX_MS) {
        setLimitReached(true);
        stop();
      }
    }, 250);
    recorder.start(1000);
    setStatus("recording");
  }, [cleanup, stop]);

  const pause = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state !== "recording") return;
    recorder.pause();
    clockRef.current.total += performance.now() - clockRef.current.since;
    clockRef.current.since = 0;
    setElapsedMs(clockRef.current.total);
    setStatus("paused");
  }, []);

  const resume = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state !== "paused") return;
    recorder.resume();
    clockRef.current.since = performance.now();
    setStatus("recording");
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setElapsedMs(0);
    setBytes(0);
    setError(null);
    setLimitReached(false);
    setStatus("idle");
  }, []);

  useEffect(
    () => () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
      cleanup();
    },
    [cleanup],
  );

  return { status, elapsedMs, level, bytes, error, result, limitReached, start, pause, resume, stop, reset };
}
