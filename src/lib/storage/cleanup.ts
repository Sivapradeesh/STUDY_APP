import type { PulseraClient } from "@/lib/supabase/client";

export const BUCKETS = ["avatars", "documents", "note-assets"] as const;

/** Every file path under a prefix (folders are walked recursively). */
export async function listFiles(supabase: PulseraClient, bucket: string, prefix: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw error;
    for (const item of data ?? []) {
      const path = `${prefix}/${item.name}`;
      // Folders come back without an id.
      if (!item.id) paths.push(...(await listFiles(supabase, bucket, path)));
      else paths.push(path);
    }
    if (!data || data.length < 100) break;
  }
  return paths;
}

async function removePaths(supabase: PulseraClient, bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

/** Removes every file the user owns (used before deleting the account). */
export async function deleteAllFiles(supabase: PulseraClient, userId: string) {
  for (const bucket of BUCKETS) {
    await removePaths(supabase, bucket, await listFiles(supabase, bucket, userId));
  }
}

/**
 * When rows are permanently deleted, the database queues their files (SQL can't
 * delete storage objects). This removes the queued files through the Storage
 * API and clears the queue. Best effort: anything left is retried next time.
 */
export async function drainDeletionQueue(supabase: PulseraClient): Promise<number> {
  const { data, error } = await supabase
    .from("storage_deletion_queue")
    .select("id, bucket_id, path, is_prefix")
    .order("id")
    .limit(500);
  if (error || !data?.length) return 0;
  let removed = 0;
  for (const row of data) {
    try {
      const paths = row.is_prefix ? await listFiles(supabase, row.bucket_id, row.path) : [row.path];
      await removePaths(supabase, row.bucket_id, paths);
      await supabase.from("storage_deletion_queue").delete().eq("id", row.id);
      removed += 1;
    } catch {
      // Leave the row for the next attempt.
    }
  }
  return removed;
}
