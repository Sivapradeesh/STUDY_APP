"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { InkTool } from "./ink";

/** "select" moves and resizes pictures; "lasso" selects handwriting. Neither writes. */
export type Tool = InkTool | "eraser" | "select" | "lasso";
type SizedTool = InkTool | "eraser";
export type EraserMode = "stroke" | "area";

export const INK_COLORS = ["#1f2937", "#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c"];
export const HIGHLIGHT_COLORS = ["#facc15", "#4ade80", "#f472b6", "#60a5fa", "#fb923c"];

type InkSettings = {
  tool: Tool;
  colors: Record<InkTool, string>;
  sizes: Record<SizedTool, number>;
  eraserMode: EraserMode;
  /** null = decide automatically (finger draws until a pen is used). */
  fingerDraws: boolean | null;
  penSeen: boolean;
  setTool: (tool: Tool) => void;
  setColor: (color: string) => void;
  setSize: (size: number) => void;
  setEraserMode: (mode: EraserMode) => void;
  setFingerDraws: (value: boolean) => void;
  markPenSeen: () => void;
};

export const useInkSettings = create<InkSettings>()(
  persist(
    (set, get) => ({
      tool: "pen",
      colors: { pen: INK_COLORS[0], pencil: INK_COLORS[0], highlighter: HIGHLIGHT_COLORS[0] },
      sizes: { pen: 4, pencil: 4, highlighter: 6, eraser: 16 },
      eraserMode: "stroke",
      fingerDraws: null,
      penSeen: false,
      setTool: (tool) => set({ tool }),
      setColor: (color) => {
        const tool = get().tool;
        if (tool === "eraser" || tool === "select" || tool === "lasso") return;
        set({ colors: { ...get().colors, [tool]: color } });
      },
      setSize: (size) => {
        const tool = get().tool;
        if (tool === "select" || tool === "lasso") return;
        set({ sizes: { ...get().sizes, [tool]: size } });
      },
      setEraserMode: (eraserMode) => set({ eraserMode }),
      setFingerDraws: (fingerDraws) => set({ fingerDraws }),
      markPenSeen: () => {
        if (!get().penSeen) set({ penSeen: true });
      },
    }),
    { name: "pulsera:ink", version: 1 },
  ),
);

/** Whether a finger touch should draw (palm rejection once a pen has been used). */
export function fingerDrawsNow(s: Pick<InkSettings, "fingerDraws" | "penSeen">) {
  return s.fingerDraws ?? !s.penSeen;
}
