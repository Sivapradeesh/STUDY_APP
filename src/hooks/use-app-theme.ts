"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef } from "react";

import { useAuth } from "@/features/auth/auth-provider";
import { usePreferences } from "@/hooks/use-profile";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { updatePreferences, type Preferences } from "@/services/profile";

export type ThemeChoice = "system" | "light" | "dark";
const CHOICES: ThemeChoice[] = ["system", "light", "dark"];

/** Theme switcher that also saves the choice to the account, so it follows the user to other devices. */
export function useAppTheme() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;

  const change = useCallback(
    (next: string) => {
      setTheme(next);
      if (!userId || !CHOICES.includes(next as ThemeChoice)) return;
      queryClient.setQueryData<Preferences>(qk.preferences, (prefs) => (prefs ? { ...prefs, theme: next } : prefs));
      // Saving is best effort: the device keeps the theme even if this request fails.
      void updatePreferences(getSupabase(), userId, { theme: next }).catch(() => undefined);
    },
    [setTheme, userId, queryClient],
  );

  return { theme: (theme ?? "system") as ThemeChoice, resolvedTheme, setTheme: change };
}

/** Applies the theme saved on the account once per visit (for example on a new device). */
export function ThemeSync() {
  const { data } = usePreferences();
  const { setTheme } = useTheme();
  const applied = useRef(false);
  useEffect(() => {
    if (!data || applied.current) return;
    applied.current = true;
    if (CHOICES.includes(data.theme as ThemeChoice)) setTheme(data.theme);
  }, [data, setTheme]);
  return null;
}
