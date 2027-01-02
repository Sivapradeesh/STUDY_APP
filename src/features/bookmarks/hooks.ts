"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import type { TablesInsert, TablesUpdate } from "@/types/database";
import { createBookmark, deleteBookmark, listBookmarks, listDocumentBookmarks, updateBookmark } from "@/services/bookmarks";

export function useBookmarks() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.bookmarks, queryFn: () => listBookmarks(getSupabase(), userId) });
}

export function useDocumentBookmarks(documentId: string | null) {
  return useQuery({
    queryKey: [...qk.bookmarks, "document", documentId ?? ""],
    queryFn: () => listDocumentBookmarks(getSupabase(), documentId as string),
    enabled: !!documentId,
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: qk.bookmarks });
}

export function useSaveBookmark() {
  const userId = useUserId();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: Omit<TablesInsert<"bookmarks">, "user_id"> | TablesUpdate<"bookmarks"> }) =>
      id ? updateBookmark(getSupabase(), id, values) : createBookmark(getSupabase(), { ...(values as Omit<TablesInsert<"bookmarks">, "user_id">), user_id: userId }),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteBookmark() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteBookmark(getSupabase(), id),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}
