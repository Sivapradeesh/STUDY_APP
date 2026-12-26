"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const subscribeNoop = () => () => {};

/** Reads text aloud with the browser's built-in voices (no data leaves the device). */
export function useReadAloud() {
  const supported = useSyncExternalStore(
    subscribeNoop,
    () => "speechSynthesis" in window,
    () => false,
  );
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback((text: string, lang?: string) => {
    if (!("speechSynthesis" in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    // Long utterances stop early in some browsers, so read sentence groups in turn.
    const chunks = text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]*\s*/g)?.reduce<string[]>((acc, sentence) => {
      const last = acc[acc.length - 1];
      if (last && last.length + sentence.length < 220) acc[acc.length - 1] = last + sentence;
      else acc.push(sentence);
      return acc;
    }, []) ?? [text];
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = lang ?? document.documentElement.lang ?? "en";
      if (index === chunks.length - 1) {
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
      }
      window.speechSynthesis.speak(utterance);
    });
    setSpeaking(true);
  }, []);

  useEffect(() => stop, [stop]);

  return { supported, speaking, speak, stop };
}
