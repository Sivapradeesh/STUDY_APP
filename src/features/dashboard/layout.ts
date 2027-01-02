import type { FeatureKey } from "@/config/features";

/** Dashboard sections the user can show, hide and reorder (saved in user_preferences.dashboard_layout). */
export const DASHBOARD_SECTIONS = [
  { id: "summary", label: "Study summary", description: "Today's goal, study time, sessions and streak", feature: "focus", half: false },
  { id: "quickActions", label: "Quick actions", description: "Shortcuts to start notes, focus, scans and more", feature: "dashboard", half: false },
  { id: "planner", label: "Today's plan", description: "Tasks and exams due today", feature: "planner", half: false },
  { id: "challenges", label: "Today's challenges", description: "Three small goals that change every day", feature: "achievements", half: false },
  { id: "weekly", label: "Focus time chart", description: "Minutes studied over the last 7 days", feature: "focus", half: true },
  { id: "subjects", label: "Your subjects", description: "Time per subject this week", feature: "subjects", half: true },
  { id: "recent", label: "Recent work", description: "Notes and files you opened lately", feature: "dashboard", half: false },
] as const satisfies readonly { id: string; label: string; description: string; feature: FeatureKey; half: boolean }[];

export type SectionId = (typeof DASHBOARD_SECTIONS)[number]["id"];
export type LayoutItem = { id: SectionId; visible: boolean };

const IDS = new Set<string>(DASHBOARD_SECTIONS.map((s) => s.id));

export function defaultLayout(): LayoutItem[] {
  return DASHBOARD_SECTIONS.map((s) => ({ id: s.id, visible: true }));
}

/**
 * Reads the stored layout defensively: unknown or repeated entries are dropped,
 * and sections added in later versions appear (visible) at the end.
 */
export function parseLayout(raw: unknown): LayoutItem[] {
  const items: LayoutItem[] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const id = typeof entry === "object" && entry && "id" in entry ? String((entry as { id: unknown }).id) : null;
      if (!id || !IDS.has(id) || seen.has(id)) continue;
      seen.add(id);
      items.push({ id: id as SectionId, visible: (entry as { visible?: unknown }).visible !== false });
    }
  }
  for (const section of DASHBOARD_SECTIONS) if (!seen.has(section.id)) items.push({ id: section.id, visible: true });
  return items;
}

export function moveItem(items: LayoutItem[], index: number, delta: -1 | 1): LayoutItem[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const next = items.slice();
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function isDefaultLayout(items: LayoutItem[]): boolean {
  const base = defaultLayout();
  return items.length === base.length && items.every((item, i) => item.id === base[i].id && item.visible);
}

/** Visible sections in order, with consecutive half-width sections paired into one row. */
export function layoutRows(items: LayoutItem[], isAvailable: (id: SectionId) => boolean): SectionId[][] {
  const visible = items.filter((i) => i.visible && isAvailable(i.id)).map((i) => i.id);
  const half = new Set<string>(DASHBOARD_SECTIONS.filter((s) => s.half).map((s) => s.id));
  const rows: SectionId[][] = [];
  for (let i = 0; i < visible.length; i++) {
    if (half.has(visible[i]) && i + 1 < visible.length && half.has(visible[i + 1])) {
      rows.push([visible[i], visible[i + 1]]);
      i++;
    } else rows.push([visible[i]]);
  }
  return rows;
}
