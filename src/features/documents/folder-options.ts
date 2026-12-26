import { childrenOf, type FolderNode } from "@/features/subjects/folder-utils";

/** Folders of one subject in tree order with their depth, for indented pickers. */
export function buildFolderOptions<T extends FolderNode>(folders: T[]): (T & { depth: number })[] {
  const out: (T & { depth: number })[] = [];
  const walk = (parent: string | null, depth: number) => {
    if (depth > 32) return;
    for (const folder of childrenOf(folders, parent)) {
      out.push({ ...folder, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
