import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import type { Tables } from "@/types/database";

export type TrashBatch = Tables<"trash_batches">;
export type RestoreResult = { item_type: string; item_id: string; moved: boolean; renamed_to: string | null };

/** Items stay in the recycle bin this long before a nightly job deletes them. */
export const TRASH_RETENTION_DAYS = 30;

export async function listTrash(supabase: PulseraClient, userId: string): Promise<TrashBatch[]> {
  return unwrap(
    await supabase.from("trash_batches").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(500),
  );
}

export async function restoreBatch(supabase: PulseraClient, batchId: string): Promise<RestoreResult> {
  return unwrap(await supabase.rpc("restore_trash_batch", { p_batch: batchId })) as RestoreResult;
}

export async function purgeBatch(supabase: PulseraClient, batchId: string) {
  unwrap(await supabase.rpc("purge_trash_batch", { p_batch: batchId }));
}

export async function emptyTrash(supabase: PulseraClient): Promise<number> {
  return unwrap(await supabase.rpc("empty_trash"));
}
