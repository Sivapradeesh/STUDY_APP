"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { browserTimeZone } from "@/lib/utilities/dates";
import {
  createSignedUrl,
  fetchPreferences,
  fetchProfile,
  updatePreferences,
  updateProfile,
  type Preferences,
  type Profile,
} from "@/services/profile";
import type { TablesUpdate } from "@/types/database";

export function useProfile() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.profile, queryFn: () => fetchProfile(getSupabase(), userId), staleTime: 5 * 60_000 });
}

export function usePreferences() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.preferences,
    queryFn: () => fetchPreferences(getSupabase(), userId),
    staleTime: 5 * 60_000,
  });
}

/** The time zone used for "today", streaks and charts: the profile's, else the device's. */
export function useTimeZone(): string {
  const { data } = useProfile();
  return data?.time_zone ?? browserTimeZone();
}

export function useUpdateProfile() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: TablesUpdate<"profiles">) => updateProfile(getSupabase(), userId, patch),
    onSuccess: (profile) => queryClient.setQueryData<Profile>(qk.profile, profile),
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useUpdatePreferences() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: TablesUpdate<"user_preferences">) => updatePreferences(getSupabase(), userId, patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: qk.preferences });
      const previous = queryClient.getQueryData<Preferences>(qk.preferences);
      if (previous) queryClient.setQueryData<Preferences>(qk.preferences, { ...previous, ...patch } as Preferences);
      return { previous };
    },
    onError: (error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(qk.preferences, context.previous);
      toast.error(errorMessage(error));
    },
    onSuccess: (preferences) => queryClient.setQueryData<Preferences>(qk.preferences, preferences),
  });
}

/** Displayable avatar: a signed URL for an uploaded photo, or the OAuth provider's picture. */
export function useAvatarUrl(profile: Profile | undefined) {
  const path = profile?.avatar_path ?? null;
  const signed = useQuery({
    queryKey: qk.avatarUrl(path),
    queryFn: () => createSignedUrl(getSupabase(), "avatars", path!, 3600),
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
  });
  if (path) return signed.data ?? null;
  return profile?.avatar_url ?? null;
}
