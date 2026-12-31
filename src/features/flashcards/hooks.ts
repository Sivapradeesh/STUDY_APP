"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import type { TablesInsert, TablesUpdate } from "@/types/database";
import {
  addCards,
  createDeckWithCards,
  deckSummaries,
  deleteCard,
  getDeck,
  listCards,
  listDecks,
  resetCard,
  studyQueue,
  updateCard,
  updateDeck,
  type Flashcard,
} from "@/services/revision";

export function useDecks() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.decks, queryFn: () => listDecks(getSupabase(), userId) });
}

export function useDeckSummaries() {
  return useQuery({ queryKey: [...qk.decks, "summaries"], queryFn: () => deckSummaries(getSupabase()), staleTime: 30_000 });
}

export function useDeck(id: string | null) {
  return useQuery({ queryKey: qk.deck(id ?? ""), queryFn: () => getDeck(getSupabase(), id as string), enabled: !!id });
}

export function useCards(deckId: string | null) {
  return useQuery({ queryKey: qk.cards(deckId ?? ""), queryFn: () => listCards(getSupabase(), deckId as string), enabled: !!deckId });
}

/** Loaded once per session; the session itself decides the order after that. */
export function useStudyQueue(deckId: string | null, key: number) {
  return useQuery({
    queryKey: [...qk.dueCards, deckId ?? "all", key],
    queryFn: () => studyQueue(getSupabase(), deckId),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

function useInvalidateRevision() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: qk.decks });
    void queryClient.invalidateQueries({ queryKey: ["flashcards"] });
  };
}

export function useCreateDeck() {
  const userId = useUserId();
  const invalidate = useInvalidateRevision();
  return useMutation({
    mutationFn: ({ deck, cards = [], source = "manual" }: { deck: Omit<TablesInsert<"flashcard_decks">, "user_id">; cards?: { front: string; back: string }[]; source?: "ai" | "manual" | "import" }) =>
      createDeckWithCards(getSupabase(), { ...deck, user_id: userId }, cards, source),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useUpdateDeck() {
  const invalidate = useInvalidateRevision();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"flashcard_decks"> }) => updateDeck(getSupabase(), id, patch),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useAddCards() {
  const invalidate = useInvalidateRevision();
  return useMutation({
    mutationFn: ({ deckId, cards }: { deckId: string; cards: { front: string; back: string }[] }) => addCards(getSupabase(), deckId, cards),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useCardActions() {
  const invalidate = useInvalidateRevision();
  const opts = { onSuccess: invalidate, onError: (error: unknown) => toast.error(errorMessage(error)) };
  return {
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Pick<TablesUpdate<"flashcards">, "front" | "back" | "is_suspended"> }) => updateCard(getSupabase(), id, patch),
      ...opts,
    }),
    reset: useMutation({ mutationFn: (card: Flashcard) => resetCard(getSupabase(), card.id), ...opts }),
    remove: useMutation({ mutationFn: (card: Flashcard) => deleteCard(getSupabase(), card.id), ...opts }),
  };
}
