import type { PulseraClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database";

export type Bookmark = Tables<"bookmarks">;
export type BookmarkKind = "website" | "youtube" | "pdf_page";

export const BOOKMARK_LIMITS = { title: 300, note: 2000 } as const;

export async function listBookmarks(supabase: PulseraClient, userId: string): Promise<Bookmark[]> {
  return unwrap(await supabase.from("bookmarks").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(2000));
}

export async function listDocumentBookmarks(supabase: PulseraClient, documentId: string): Promise<Bookmark[]> {
  return unwrap(await supabase.from("bookmarks").select("*").eq("kind", "pdf_page").eq("document_id", documentId).order("page_number"));
}

export async function createBookmark(supabase: PulseraClient, row: TablesInsert<"bookmarks">): Promise<Bookmark> {
  return unwrap(await supabase.from("bookmarks").insert(row).select("*").single());
}

export async function updateBookmark(supabase: PulseraClient, id: string, patch: TablesUpdate<"bookmarks">): Promise<Bookmark> {
  return unwrap(await supabase.from("bookmarks").update(patch).eq("id", id).select("*").single());
}

export async function deleteBookmark(supabase: PulseraClient, id: string) {
  unwrap(await supabase.from("bookmarks").delete().eq("id", id).select("id"));
}
