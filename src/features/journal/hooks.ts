"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { deleteJournal, focusBetween, listJournal, saveJournal, type JournalEntry, type JournalValues } from "@/services/journal";

export function useJournal() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.journal, queryFn: () => listJournal(getSupabase(), userId) });
}

export function useSaveJournal() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ date, values }: { date: string; values: JournalValues }) => saveJournal(getSupabase(), userId, date, values),
    onSuccess: (saved) => {
      queryClient.setQueryData<JournalEntry[]>(qk.journal, (list) => {
        const rest = (list ?? []).filter((e) => e.entry_date !== saved.entry_date);
        return [saved, ...rest].sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1));
      });
      void queryClient.invalidateQueries({ queryKey: ["daily-challenges"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteJournal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteJournal(getSupabase(), id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.journal }),
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDayFocus(from: Date, to: Date) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...qk.sessions, "between", from.toISOString(), to.toISOString()],
    queryFn: () => focusBetween(getSupabase(), userId, from, to),
  });
}
