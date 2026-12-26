"use client";

import { useQuery } from "@tanstack/react-query";

import { publicEnv } from "@/lib/env";

type AuthSettings = {
  external?: Record<string, boolean>;
  disable_signup?: boolean;
  mailer_autoconfirm?: boolean;
};

/**
 * Reads the project's public auth settings so the UI only offers sign-in
 * methods that are actually enabled (e.g. Google needs an OAuth client).
 */
export function useAuthSettings() {
  return useQuery({
    queryKey: ["auth-settings"],
    queryFn: async (): Promise<AuthSettings> => {
      const response = await fetch(`${publicEnv.supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: publicEnv.supabasePublishableKey },
      });
      if (!response.ok) throw new Error(`Auth settings unavailable (${response.status})`);
      return response.json();
    },
    staleTime: 10 * 60_000,
    retry: 1,
  });
}
