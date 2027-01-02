import type { PulseraClient } from "@/lib/supabase/client";
import { errorMessage, unwrap } from "@/lib/supabase/errors";
import type { Json } from "@/types/database";

type Row = Record<string, unknown>;

/**
 * What a backup can bring back, in the order rows must arrive so every parent is
 * restored before its children. Files (documents, recordings, scans, pictures),
 * the profile, settings, badges and notifications are not restored.
 */
export const RESTORE_ORDER = [
  { table: "trash_batches", label: null },
  { table: "subject_groups", label: "Subject groups" },
  { table: "subjects", label: "Subjects" },
  { table: "folders", label: "Folders" },
  { table: "notes", label: "Notes" },
  { table: "note_pages", label: "Notebook pages" },
  { table: "note_versions", label: "Note history" },
  { table: "tasks", label: "Planner items" },
  { table: "task_completions", label: "Completed repeats" },
  { table: "study_sessions", label: "Focus sessions" },
  { table: "study_goals", label: "Study goals" },
  { table: "study_journal", label: "Journal entries" },
  { table: "exams", label: "Exams" },
  { table: "flashcard_decks", label: "Flashcard decks" },
  { table: "flashcards", label: "Flashcards" },
  { table: "flashcard_reviews", label: "Flashcard reviews" },
  { table: "practice_tests", label: "Practice tests" },
  { table: "practice_attempts", label: "Practice attempts" },
  { table: "ai_conversations", label: "AI chats" },
  { table: "ai_messages", label: "AI messages" },
  { table: "bookmarks", label: "Bookmarks" },
] as const;

export type RestoreTable = (typeof RESTORE_ORDER)[number]["table"];

export type Backup = {
  exportedAt: string | null;
  /** The account the backup came from; restoring into another account copies everything with new ids. */
  sourceUser: string | null;
  tables: Partial<Record<RestoreTable, Row[]>>;
  /** Files listed in the backup; their contents aren't in it. */
  fileCount: number;
};

export class BackupError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads a file made by Settings → Data & privacy → Download my data. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("This file isn't a Pulsera backup. Choose the .json file from “Download my data”.");
  }
  if (!isRow(data) || data.app !== "Pulsera" || !isRow(data.tables)) {
    throw new BackupError("This file isn't a Pulsera backup. Choose the .json file from “Download my data”.");
  }
  if (typeof data.format !== "number" || data.format < 1) throw new BackupError("This backup is damaged and can't be read.");
  if (data.format > 1) throw new BackupError("This backup was made by a newer version of Pulsera. Reload the page and try again.");

  const raw = data.tables;
  const tables: Backup["tables"] = {};
  for (const { table } of RESTORE_ORDER) {
    const rows = raw[table];
    if (rows === undefined || rows === null) continue;
    if (!Array.isArray(rows)) throw new BackupError("This backup is damaged and can't be read.");
    const valid = rows.filter((r): r is Row => isRow(r) && typeof r.id === "string");
    if (valid.length) tables[table] = valid;
  }

  const profile = Array.isArray(raw.profiles) ? raw.profiles.find(isRow) : undefined;
  let sourceUser = typeof profile?.id === "string" ? profile.id : null;
  if (!sourceUser) {
    outer: for (const rows of Object.values(tables)) {
      for (const row of rows ?? []) {
        if (typeof row.user_id === "string") {
          sourceUser = row.user_id;
          break outer;
        }
      }
    }
  }

  return {
    exportedAt: typeof data.exported_at === "string" ? data.exported_at : null,
    sourceUser: sourceUser && UUID.test(sourceUser) ? sourceUser : null,
    tables,
    fileCount: Array.isArray(raw.documents) ? raw.documents.length : 0,
  };
}

/** Rows a restore would send, per table, in restore order. */
export function backupContents(backup: Backup): { table: RestoreTable; label: string; count: number }[] {
  return RESTORE_ORDER.flatMap(({ table, label }) => {
    const count = backup.tables[table]?.length ?? 0;
    return label && count ? [{ table, label, count }] : [];
  });
}

/** Parents before their subfolders, so each folder's parent already exists when it's restored. */
export function orderFolders<T extends Row>(rows: T[]): T[] {
  const ids = new Set(rows.map((r) => r.id));
  const children = new Map<unknown, T[]>();
  const roots: T[] = [];
  for (const row of rows) {
    if (row.parent_id == null || !ids.has(row.parent_id)) roots.push(row);
    else children.set(row.parent_id, [...(children.get(row.parent_id) ?? []), row]);
  }
  const ordered: T[] = [];
  const seen = new Set<unknown>();
  const queue = [...roots];
  while (queue.length) {
    const row = queue.shift() as T;
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    ordered.push(row);
    queue.push(...(children.get(row.id) ?? []));
  }
  // Folders caught in a loop go last; the database refuses them.
  for (const row of rows) if (!seen.has(row.id)) ordered.push(row);
  return ordered;
}

/** Splits rows into requests small enough to finish well inside the database's time limit. */
export function chunkRows<T>(rows: T[], maxRows = 200, maxChars = 1_000_000): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let size = 0;
  for (const row of rows) {
    const length = JSON.stringify(row).length;
    if (current.length && (current.length >= maxRows || size + length > maxChars)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(row);
    size += length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

export type RestoreCounts = { restored: number; present: number; skipped: number };
export type RestoreProgress = { label: string; done: number; total: number };

/** A restore that stopped part-way; what was restored before it stopped is kept. */
export class RestoreStoppedError extends Error {
  constructor(
    message: string,
    readonly counts: RestoreCounts,
  ) {
    super(message);
  }
}

/**
 * Sends a backup to the database table by table. Safe to run again with the same
 * file: rows that are already there are left as they are and counted as present.
 */
export async function restoreBackup(
  supabase: PulseraClient,
  backup: Backup,
  onProgress?: (progress: RestoreProgress) => void,
): Promise<RestoreCounts> {
  const steps = RESTORE_ORDER.flatMap(({ table, label }) => {
    const rows = backup.tables[table];
    if (!rows?.length) return [];
    return [{ table, label: label ?? "Recycle bin", chunks: chunkRows(table === "folders" ? orderFolders(rows) : rows) }];
  });
  const total = steps.reduce((n, s) => n + s.chunks.length, 0);
  const counts: RestoreCounts = { restored: 0, present: 0, skipped: 0 };
  let done = 0;

  for (const step of steps) {
    for (const chunk of step.chunks) {
      onProgress?.({ label: step.label, done, total });
      let result: Partial<RestoreCounts> | null;
      try {
        result = unwrap(
          await supabase.rpc("restore_backup_rows", { p_table: step.table, p_rows: chunk as Json, p_source_user: backup.sourceUser }),
        ) as Partial<RestoreCounts> | null;
      } catch (error) {
        throw new RestoreStoppedError(errorMessage(error), counts);
      }
      counts.restored += result?.restored ?? 0;
      counts.present += result?.present ?? 0;
      counts.skipped += result?.skipped ?? 0;
      done += 1;
    }
  }
  onProgress?.({ label: "Done", done, total });
  return counts;
}
