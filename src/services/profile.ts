import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import type { Tables, TablesUpdate } from "@/types/database";

export type Profile = Tables<"profiles">;
export type Preferences = Tables<"user_preferences">;

export async function fetchProfile(supabase: PulseraClient, userId: string): Promise<Profile> {
  return unwrap(await supabase.from("profiles").select("*").eq("id", userId).single());
}

export async function updateProfile(supabase: PulseraClient, userId: string, patch: TablesUpdate<"profiles">) {
  return unwrap(await supabase.from("profiles").update(patch).eq("id", userId).select("*").single());
}

export async function fetchPreferences(supabase: PulseraClient, userId: string): Promise<Preferences> {
  return unwrap(await supabase.from("user_preferences").select("*").eq("user_id", userId).single());
}

export async function updatePreferences(
  supabase: PulseraClient,
  userId: string,
  patch: TablesUpdate<"user_preferences">,
) {
  return unwrap(await supabase.from("user_preferences").update(patch).eq("user_id", userId).select("*").single());
}

export async function createSignedUrl(supabase: PulseraClient, bucket: string, path: string, expiresIn = 3600) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
