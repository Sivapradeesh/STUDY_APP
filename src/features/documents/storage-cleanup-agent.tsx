"use client";

import { useEffect } from "react";

import { drainDeletionQueue } from "@/lib/storage/cleanup";
import { getSupabase } from "@/lib/supabase/client";

/**
 * Removes files whose records were permanently deleted (by emptying the recycle
 * bin, its 30-day clean-up, or the nightly orphan check). Runs once, quietly,
 * a little after sign-in; anything left is retried next time.
 */
export function StorageCleanupAgent() {
  useEffect(() => {
    const timer = setTimeout(() => {
      if (navigator.onLine) void drainDeletionQueue(getSupabase()).catch(() => undefined);
    }, 8000);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
