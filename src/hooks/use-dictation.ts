"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Voice typing with the browser's own speech recognition (Web Speech API).
 * Chrome, Edge and Safari support it; Firefox doesn't, so callers hide the
 * control when `supported` is false. The browser vendor's speech service turns
 * the audio into text: Pulsera never receives or stores the audio.
 */

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noopSubscribe = () => () => undefined;

export function useSpeechSupported(): boolean {
  return useSyncExternalStore(noopSubscribe, () => recognitionConstructor() !== null, () => false);
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow it in your browser's site settings.",
  "service-not-allowed": "Voice typing isn't allowed in this browser.",
  "audio-capture": "No microphone was found.",
  network: "Voice typing needs an internet connection in this browser.",
  "no-speech": "No speech was heard. Try again a little closer to the microphone.",
  "language-not-supported": "Voice typing doesn't support your browser's language.",
};

type DictationOptions = {
  lang?: string;
  /** Restart after the browser ends recognition on a pause (for long recordings). */
  keepAlive?: boolean;
};

export function useDictation(onFinal: (text: string) => void, { lang, keepAlive = false }: DictationOptions = {}) {
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  });

  const supported = useSpeechSupported();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const wantedRef = useRef(false);
  const restartRef = useRef<() => void>(() => undefined);

  const stop = useCallback(() => {
    wantedRef.current = false;
    recognitionRef.current?.stop();
  }, []);

  const begin = useCallback(() => {
    const Constructor = recognitionConstructor();
    if (!Constructor || recognitionRef.current) return;
    const recognition = new Constructor();
    recognition.lang = lang ?? (typeof navigator !== "undefined" ? navigator.language : "en-US");
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) {
          if (text.trim()) onFinalRef.current(text.trim());
        } else {
          pending += text;
        }
      }
      setInterim(pending);
    };
    recognition.onerror = (event) => {
      // A pause in speech is normal in a lecture; anything else stops for good.
      if (event.error === "no-speech" && keepAlive) return;
      if (event.error !== "aborted") {
        wantedRef.current = false;
        setError(ERRORS[event.error] ?? "Voice typing stopped unexpectedly.");
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setInterim("");
      if (wantedRef.current && keepAlive) {
        window.setTimeout(() => wantedRef.current && restartRef.current(), 250);
        return;
      }
      setListening(false);
    };
    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      wantedRef.current = false;
      setListening(false);
      setError("Voice typing couldn't start.");
    }
  }, [lang, keepAlive]);

  useEffect(() => {
    restartRef.current = begin;
  }, [begin]);

  const start = useCallback(() => {
    wantedRef.current = true;
    setError(null);
    begin();
  }, [begin]);

  const toggle = useCallback(() => (recognitionRef.current ? stop() : start()), [start, stop]);

  useEffect(
    () => () => {
      wantedRef.current = false;
      recognitionRef.current?.abort();
    },
    [],
  );

  return { supported, listening, interim, error, start, stop, toggle };
}

/** Adds dictated words to existing text with one space between them. */
export function appendDictation(current: string, addition: string): string {
  const text = addition.trim();
  if (!text) return current;
  if (!current.trim()) return text.charAt(0).toUpperCase() + text.slice(1);
  return /\s$/.test(current) ? current + text : `${current} ${text}`;
}
