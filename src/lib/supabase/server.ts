import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import { assertPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import type { PulseraClient } from "./client";

/** Supabase client bound to the request's auth cookies (route handlers only). */
export async function createSupabaseServerClient(): Promise<PulseraClient> {
  const { supabaseUrl, supabasePublishableKey } = assertPublicEnv();
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a context that cannot set cookies; the proxy refreshes the session.
        }
      },
    },
  });
}

export type RequestAuth = { supabase: PulseraClient; userId: string };

/**
 * Authenticates an API request. Accepts the web session cookie, or an
 * `Authorization: Bearer <access token>` header so the future Android and iOS
 * apps can call the same endpoints. The token is verified, never trusted as-is,
 * and every query made with the returned client still runs under RLS.
 */
export async function authenticateRequest(request: Request): Promise<RequestAuth | null> {
  const { supabaseUrl, supabasePublishableKey } = assertPublicEnv();
  const header = request.headers.get("authorization");

  if (header?.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    if (!token) return null;
    const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.getClaims(token);
    const sub = data?.claims?.sub;
    if (error || typeof sub !== "string") return null;
    return { supabase, userId: sub };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || typeof sub !== "string") return null;
  return { supabase, userId: sub };
}
