import {
  BookMarked,
  CalendarClock,
  FileText,
  Folder,
  Layers,
  LibraryBig,
  ListTodo,
  NotebookPen,
  StickyNote,
  type LucideIcon,
} from "lucide-react";

import { features, type FeatureKey } from "@/config/features";
import type { Database } from "@/types/database";

export type SearchHit = Database["public"]["Functions"]["search_workspace"]["Returns"][number];

type KindInfo = { label: string; icon: LucideIcon; feature: FeatureKey; href: (hit: SearchHit) => string };

const KINDS: Record<string, KindInfo> = {
  subject: { label: "Subjects", icon: LibraryBig, feature: "subjects", href: (h) => `/subjects/${h.id}` },
  folder: {
    label: "Folders",
    icon: Folder,
    feature: "subjects",
    href: (h) => `/subjects/${h.subject_id}/folders/${h.id}`,
  },
  note: { label: "Notes", icon: NotebookPen, feature: "notes", href: (h) => `/notes/open?id=${h.id}` },
  document: { label: "Documents", icon: FileText, feature: "documents", href: (h) => `/documents/view?id=${h.id}` },
  task: { label: "Tasks", icon: ListTodo, feature: "planner", href: (h) => `/planner?task=${h.id}` },
  exam: { label: "Exams", icon: CalendarClock, feature: "planner", href: (h) => `/planner?exam=${h.id}` },
  deck: { label: "Flashcard decks", icon: Layers, feature: "flashcards", href: (h) => `/flashcards?deck=${h.id}` },
  flashcard: { label: "Flashcards", icon: StickyNote, feature: "flashcards", href: (h) => `/flashcards?deck=${h.parent_id}` },
  bookmark: { label: "Bookmarks", icon: BookMarked, feature: "bookmarks", href: () => `/bookmarks` },
};

export function searchKind(kind: string): KindInfo | undefined {
  const info = KINDS[kind];
  return info && features[info.feature] ? info : undefined;
}

/** Results grouped by kind, in a stable order, keeping only modules that are enabled. */
export function groupSearchHits(hits: SearchHit[]) {
  const groups = new Map<string, { info: KindInfo; hits: SearchHit[] }>();
  for (const hit of hits) {
    const info = searchKind(hit.kind);
    if (!info) continue;
    const group = groups.get(hit.kind) ?? { info, hits: [] };
    group.hits.push(hit);
    groups.set(hit.kind, group);
  }
  return Object.keys(KINDS)
    .filter((kind) => groups.has(kind))
    .map((kind) => ({ kind, ...groups.get(kind)! }));
}
