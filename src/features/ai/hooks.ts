"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { usePreferences, useUpdatePreferences } from "@/hooks/use-profile";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import {
  deleteAllConversations,
  deleteConversation,
  getConversation,
  listConversations,
  listMessages,
  renameConversation,
  type Conversation,
} from "@/services/ai";

import { fetchAiStatus } from "./api";

export function useAiStatus() {
  return useQuery({ queryKey: ["ai-status"], queryFn: fetchAiStatus, staleTime: 10 * 60_000, retry: 1 });
}

export function useConversations() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.conversations, queryFn: () => listConversations(getSupabase(), userId) });
}

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: [...qk.conversations, "detail", id],
    queryFn: () => getConversation(getSupabase(), id as string),
    enabled: !!id,
  });
}

export function useMessages(conversationId: string | null) {
  return useQuery({
    queryKey: qk.messages(conversationId ?? "none"),
    queryFn: () => listMessages(getSupabase(), conversationId as string),
    enabled: !!conversationId,
  });
}

export function useRenameConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => renameConversation(getSupabase(), id, title),
    onSuccess: (row) => {
      queryClient.setQueryData<Conversation[]>(qk.conversations, (list) => list?.map((c) => (c.id === row.id ? row : c)));
      void queryClient.invalidateQueries({ queryKey: [...qk.conversations, "detail", row.id] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteConversation(getSupabase(), id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<Conversation[]>(qk.conversations, (list) => list?.filter((c) => c.id !== id));
      queryClient.removeQueries({ queryKey: qk.messages(id) });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteAllConversations() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteAllConversations(getSupabase(), userId),
    onSuccess: () => {
      queryClient.setQueryData<Conversation[]>(qk.conversations, []);
      queryClient.removeQueries({ queryKey: ["ai-messages"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/** Whether the student agreed to send picked material to the AI provider, and a way to agree or withdraw. */
export function useAiConsent() {
  const preferences = usePreferences();
  const update = useUpdatePreferences();
  return {
    loading: preferences.isPending,
    consented: !!preferences.data?.ai_data_consent_at,
    agree: () => update.mutateAsync({ ai_data_consent_at: new Date().toISOString() }),
    withdraw: () => update.mutateAsync({ ai_data_consent_at: null }),
    pending: update.isPending,
  };
}
