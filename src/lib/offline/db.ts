import Dexie, { type Table } from "dexie";

import type { Json } from "@/types/database";
import { LOCAL_DB_NAME } from "./local-data";

/** A note as last seen or edited on this device. */
export type LocalNote = {
  id: string;
  userId: string;
  title: string;
  content: Json | null;
  contentText: string;
  wordCount: number;
  /** Server version this local copy is based on. */
  baseVersion: number;
  /** Local edits not yet saved to the server. */
  dirty: boolean;
  updatedAt: number;
  subjectId: string | null;
  folderId: string | null;
  noteType: "text" | "handwritten";
};

/** A handwritten page as last seen or edited on this device. */
export type LocalPage = {
  id: string;
  noteId: string;
  userId: string;
  pageNumber: number;
  template: string;
  width: number;
  height: number;
  strokes: Json;
  images: Json;
  baseVersion: number;
  dirty: boolean;
  updatedAt: number;
};

/** A document the user chose to keep on this device for offline reading. */
export type LocalFile = {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  savedAt: number;
  /** The document's details when it was saved (shown in lists while offline). */
  meta: Record<string, unknown>;
};

class PulseraLocalDb extends Dexie {
  notes!: Table<LocalNote, string>;
  pages!: Table<LocalPage, string>;
  files!: Table<LocalFile, string>;

  constructor() {
    super(LOCAL_DB_NAME);
    this.version(1).stores({
      notes: "id, userId, dirty, updatedAt",
      pages: "id, noteId, userId, dirty",
    });
    this.version(2).stores({
      files: "id, userId, savedAt",
    });
  }
}

export const localDb = new PulseraLocalDb();
