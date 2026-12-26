import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { assertPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

export type PulseraClient = SupabaseClient<Database>;

let browserClient: PulseraClient | undefined;

/** The browser Supabase client. Every query runs as the signed-in user under RLS. */
export function getSupabase(): PulseraClient {
  if (!browserClient) {
    const { supabaseUrl, supabasePublishableKey } = assertPublicEnv();
    browserClient = createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
  }
  return browserClient;
}
