import { z } from "zod";

/**
 * Study material the user picked for the AI. Only titles and text of these
 * items are sent to the provider: never names, emails or other profile data.
 */
export const SelectionSchema = z.object({
  subjectId: z.uuid().nullish(),
  folderIds: z.array(z.uuid()).max(20).default([]),
  documentIds: z.array(z.uuid()).max(40).default([]),
  noteIds: z.array(z.uuid()).max(40).default([]),
});
export type Selection = z.infer<typeof SelectionSchema>;

export const MAX_CONTEXT_CHARS = 120_000;
const MAX_ITEMS = 40;
const MIN_USEFUL_CHARS = 40;

export type MaterialItem = {
  type: "document" | "note";
  id: string;
  title: string;
  text: string;
  /** Picked by the user directly, rather than through a folder or subject. */
  explicit: boolean;
  updatedAt: string;
};

export type ContextSource = { n: number; type: "document" | "note"; id: string; title: string; chars: number; truncated: boolean };
export type SkippedItem = { type: "document" | "note"; id: string; title: string; reason: string };

export type BuiltContext = { text: string; sources: ContextSource[]; skipped: SkippedItem[] };

function clean(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function escapeAttr(value: string) {
  return value.replace(/[<>"&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", '"': "&quot;", "&": "&amp;" })[c] ?? c);
}

/**
 * Packs material into a numbered block the model can cite as [1], [2] …,
 * within a character budget. Explicitly picked items go first, then the most
 * recently updated.
 */
export function assembleContext(items: MaterialItem[], budget = MAX_CONTEXT_CHARS): BuiltContext {
  const skipped: SkippedItem[] = [];
  const usable: MaterialItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const key = `${item.type}:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const text = clean(item.text);
    if (text.length < MIN_USEFUL_CHARS) {
      skipped.push({
        type: item.type,
        id: item.id,
        title: item.title,
        reason: item.type === "note" ? "This note has no typed text yet." : "No readable text (images, scans and Office files can't be read yet).",
      });
      continue;
    }
    usable.push({ ...item, text });
  }
  usable.sort((a, b) => Number(b.explicit) - Number(a.explicit) || b.updatedAt.localeCompare(a.updatedAt));

  const sources: ContextSource[] = [];
  const blocks: string[] = [];
  let remaining = budget;
  for (const item of usable) {
    if (sources.length >= MAX_ITEMS || remaining < 500) {
      skipped.push({ type: item.type, id: item.id, title: item.title, reason: "Left out to keep the request a manageable size." });
      continue;
    }
    // Share the budget fairly between the items still to come.
    const left = Math.min(usable.length - sources.length, MAX_ITEMS - sources.length);
    const share = Math.max(2000, Math.floor(remaining / left));
    const take = Math.min(item.text.length, share, remaining);
    const truncated = take < item.text.length;
    const body = truncated ? `${item.text.slice(0, take)}\n[…shortened]` : item.text;
    const n = sources.length + 1;
    blocks.push(`<source n="${n}" type="${item.type}" title="${escapeAttr(item.title)}">\n${body}\n</source>`);
    sources.push({ n, type: item.type, id: item.id, title: item.title, chars: take, truncated });
    remaining -= take;
  }
  return { text: blocks.length ? `<material>\n${blocks.join("\n\n")}\n</material>` : "", sources, skipped };
}

/** Every folder id below the given ones (inclusive), skipping private folders that weren't picked directly. */
export function expandFolders(
  folders: { id: string; parent_id: string | null; is_private: boolean }[],
  picked: string[],
): { ids: Set<string>; privateSkipped: number } {
  const children = new Map<string, typeof folders>();
  for (const f of folders) {
    const list = children.get(f.parent_id ?? "") ?? [];
    list.push(f);
    children.set(f.parent_id ?? "", list);
  }
  const ids = new Set<string>();
  let privateSkipped = 0;
  const visit = (id: string, depth: number) => {
    if (ids.has(id) || depth > 50) return;
    ids.add(id);
    for (const child of children.get(id) ?? []) {
      if (child.is_private) {
        privateSkipped += 1;
        continue;
      }
      visit(child.id, depth + 1);
    }
  };
  for (const id of picked) visit(id, 0);
  return { ids, privateSkipped };
}
