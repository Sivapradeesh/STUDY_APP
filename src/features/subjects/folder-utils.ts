export type FolderNode = { id: string; parent_id: string | null; name: string; position: number };

export function childrenOf<T extends FolderNode>(folders: T[], parentId: string | null): T[] {
  return folders
    .filter((f) => f.parent_id === parentId)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Ancestors from the top of the subject down to (and including) the folder. */
export function pathTo<T extends FolderNode>(folders: T[], folderId: string | null): T[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: T[] = [];
  let current = byId.get(folderId);
  let guard = 0;
  while (current && guard++ < 128) {
    path.unshift(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return path;
}

/** The folder and every folder below it. */
export function descendantIds<T extends FolderNode>(folders: T[], folderId: string): Set<string> {
  const ids = new Set([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of folders) {
      if (f.parent_id && ids.has(f.parent_id) && !ids.has(f.id)) {
        ids.add(f.id);
        changed = true;
      }
    }
  }
  return ids;
}

/** True when moving `folderId` under `targetParentId` is allowed (not into itself or its own subfolders). */
export function canMoveInto<T extends FolderNode>(folders: T[], folderId: string, targetParentId: string | null): boolean {
  if (targetParentId === null) return true;
  return !descendantIds(folders, folderId).has(targetParentId);
}
