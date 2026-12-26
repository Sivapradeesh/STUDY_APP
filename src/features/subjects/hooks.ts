"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage, unwrap } from "@/lib/supabase/errors";
import {
  createFolder,
  createSubject,
  createSubjectGroup,
  deleteSubjectGroup,
  listFolders,
  listSubjectGroups,
  listSubjects,
  listSubjectSummaries,
  moveFolder,
  moveToTrash,
  reorderSubjectGroups,
  reorderSubjects,
  updateFolder,
  updateSubject,
  updateSubjectGroup,
  type Folder,
  type Subject,
  type SubjectGroup,
  type TrashableType,
} from "@/services/subjects";
import type { TablesInsert, TablesUpdate } from "@/types/database";

// ── Queries ──────────────────────────────────────────────────────────────────
export function useSubjectGroups() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.subjectGroups, queryFn: () => listSubjectGroups(getSupabase(), userId) });
}

export function useSubjects() {
  const userId = useUserId();
  return useQuery({ queryKey: qk.subjects, queryFn: () => listSubjects(getSupabase(), userId) });
}

/** One subject, read from the subjects list cache when available. */
export function useSubject(id: string) {
  const subjects = useSubjects();
  return { ...subjects, data: subjects.data?.find((s) => s.id === id) ?? null };
}

export function useSubjectSummaries(days = 7) {
  return useQuery({
    queryKey: [...qk.subjects, "summaries", days],
    queryFn: () => listSubjectSummaries(getSupabase(), days),
    staleTime: 60_000,
  });
}

export function useFolders(subjectId: string | null | undefined) {
  return useQuery({
    queryKey: qk.folders(subjectId ?? "none"),
    queryFn: () => listFolders(getSupabase(), subjectId!),
    enabled: Boolean(subjectId),
  });
}

// ── Subject mutations ───────────────────────────────────────────────────────
export function useCreateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: TablesInsert<"subjects">) => createSubject(getSupabase(), values),
    onSuccess: (subject) => {
      queryClient.setQueryData<Subject[]>(qk.subjects, (list) => (list ? [...list, subject] : [subject]));
      void queryClient.invalidateQueries({ queryKey: qk.subjects });
    },
  });
}

export function useUpdateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"subjects"> }) => updateSubject(getSupabase(), id, patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: qk.subjects, exact: true });
      const previous = queryClient.getQueryData<Subject[]>(qk.subjects);
      queryClient.setQueryData<Subject[]>(qk.subjects, (list) =>
        list?.map((s) => (s.id === id ? ({ ...s, ...patch } as Subject) : s)),
      );
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(qk.subjects, context.previous);
      toast.error(errorMessage(error));
    },
    onSuccess: (subject) => {
      queryClient.setQueryData<Subject[]>(qk.subjects, (list) => list?.map((s) => (s.id === subject.id ? subject : s)));
    },
  });
}

export function useReorderSubjects() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: { groupId: string | null; ids: string[] }[]) => {
      for (const change of changes) await reorderSubjects(getSupabase(), change.groupId, change.ids);
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.subjects, exact: true }),
  });
}

// ── Group mutations ──────────────────────────────────────────────────────────
export function useCreateSubjectGroup() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, position }: { name: string; position: number }) =>
      createSubjectGroup(getSupabase(), userId, name, position),
    onSuccess: (group) => {
      queryClient.setQueryData<SubjectGroup[]>(qk.subjectGroups, (list) => (list ? [...list, group] : [group]));
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useUpdateSubjectGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"subject_groups"> }) =>
      updateSubjectGroup(getSupabase(), id, patch),
    onMutate: async ({ id, patch }) => {
      const previous = queryClient.getQueryData<SubjectGroup[]>(qk.subjectGroups);
      queryClient.setQueryData<SubjectGroup[]>(qk.subjectGroups, (list) =>
        list?.map((g) => (g.id === id ? ({ ...g, ...patch } as SubjectGroup) : g)),
      );
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(qk.subjectGroups, context.previous);
      toast.error(errorMessage(error));
    },
  });
}

export function useDeleteSubjectGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSubjectGroup(getSupabase(), id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.subjectGroups });
      void queryClient.invalidateQueries({ queryKey: qk.subjects, exact: true });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useReorderSubjectGroups() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => reorderSubjectGroups(getSupabase(), ids),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.subjectGroups }),
  });
}

// ── Folder mutations ─────────────────────────────────────────────────────────
export function useCreateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: TablesInsert<"folders">) => createFolder(getSupabase(), values),
    onSuccess: (folder) => {
      queryClient.setQueryData<Folder[]>(qk.folders(folder.subject_id), (list) => (list ? [...list, folder] : [folder]));
      void queryClient.invalidateQueries({ queryKey: qk.allFolders });
    },
  });
}

export function useUpdateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; subjectId: string; patch: TablesUpdate<"folders"> }) =>
      updateFolder(getSupabase(), id, patch),
    onMutate: async ({ id, subjectId, patch }) => {
      const key = qk.folders(subjectId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Folder[]>(key);
      queryClient.setQueryData<Folder[]>(key, (list) => list?.map((f) => (f.id === id ? ({ ...f, ...patch } as Folder) : f)));
      return { previous, key };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(context.key, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: (_data, _error, vars) => queryClient.invalidateQueries({ queryKey: qk.folders(vars.subjectId) }),
  });
}

export function useMoveFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, target }: { id: string; fromSubjectId: string; target: { subjectId: string; parentId: string | null } }) =>
      moveFolder(getSupabase(), id, target),
    onSuccess: (_folder, vars) => {
      void queryClient.invalidateQueries({ queryKey: qk.folders(vars.fromSubjectId) });
      void queryClient.invalidateQueries({ queryKey: qk.folders(vars.target.subjectId) });
      void queryClient.invalidateQueries({ queryKey: qk.allFolders });
      void queryClient.invalidateQueries({ queryKey: qk.notes });
      void queryClient.invalidateQueries({ queryKey: qk.documents });
      void queryClient.invalidateQueries({ queryKey: [...qk.subjects, "summaries"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

// ── Recycle bin ──────────────────────────────────────────────────────────────
const TRASH_LABEL: Record<TrashableType, string> = {
  subject: "Subject",
  folder: "Folder",
  note: "Note",
  document: "Document",
  flashcard_deck: "Deck",
};

/** Moves an item to the recycle bin and offers an Undo that restores it. */
export function useMoveToTrash() {
  const queryClient = useQueryClient();

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: qk.subjects });
    void queryClient.invalidateQueries({ queryKey: ["folders"] });
    void queryClient.invalidateQueries({ queryKey: qk.notes });
    void queryClient.invalidateQueries({ queryKey: qk.documents });
    void queryClient.invalidateQueries({ queryKey: qk.decks });
    void queryClient.invalidateQueries({ queryKey: qk.trash });
    void queryClient.invalidateQueries({ queryKey: qk.storageUsage });
  }

  return useMutation({
    mutationFn: ({ type, id }: { type: TrashableType; id: string; name?: string }) => moveToTrash(getSupabase(), type, id),
    onSuccess: (batchId, vars) => {
      invalidateAll();
      toast.success(`${TRASH_LABEL[vars.type]} moved to the recycle bin`, {
        description: vars.name,
        duration: 10_000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              unwrap(await getSupabase().rpc("restore_trash_batch", { p_batch: batchId }));
              invalidateAll();
              toast.success("Restored");
            } catch (error) {
              toast.error(errorMessage(error));
            }
          },
        },
      });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
