"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { FocusMode, NextPhase } from "./focus-plan";

type FocusSetup = {
  mode: FocusMode;
  subjectId: string | null;
  /** The planner task the next focus session counts towards. */
  taskId: string | null;
  custom: { focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number };
  countdownMinutes: number;
  /** The phase suggested after the last session in a cycle mode. */
  upNext: (NextPhase & { mode: FocusMode }) | null;
  /** Device clock minus database clock, measured when a run starts. */
  clockOffset: { sessionId: string; ms: number } | null;
  setMode: (mode: FocusMode) => void;
  setSubject: (subjectId: string | null) => void;
  setTask: (taskId: string | null) => void;
  setCustom: (patch: Partial<FocusSetup["custom"]>) => void;
  setCountdown: (minutes: number) => void;
  setUpNext: (next: FocusSetup["upNext"]) => void;
  setClockOffset: (offset: FocusSetup["clockOffset"]) => void;
};

/**
 * Timer setup remembered on this device (not personal data: a mode, minutes
 * and a subject id). The session itself always lives in the database.
 */
export const useFocusStore = create<FocusSetup>()(
  persist(
    (set) => ({
      mode: "pomodoro",
      subjectId: null,
      taskId: null,
      custom: { focusMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 20 },
      countdownMinutes: 30,
      upNext: null,
      clockOffset: null,
      setMode: (mode) => set({ mode, upNext: null }),
      setSubject: (subjectId) => set({ subjectId }),
      setTask: (taskId) => set({ taskId }),
      setCustom: (patch) => set((state) => ({ custom: { ...state.custom, ...patch } })),
      setCountdown: (countdownMinutes) => set({ countdownMinutes }),
      setUpNext: (upNext) => set({ upNext }),
      setClockOffset: (clockOffset) => set({ clockOffset }),
    }),
    { name: "pulsera:focus", version: 1 },
  ),
);

/** A random id for this browser, so history can show which device a session ran on. */
export function deviceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    let id = localStorage.getItem("pulsera:device:id");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("pulsera:device:id", id);
    }
    return id;
  } catch {
    return null;
  }
}
