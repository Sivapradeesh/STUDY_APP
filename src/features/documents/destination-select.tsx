"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSubjects } from "@/features/subjects/hooks";
import { useAllFolders } from "@/features/subjects/move-dialog";
import { buildFolderOptions } from "./folder-options";

const NONE = "__none__";
const ROOT = "__root__";

export type Destination = { subjectId: string | null; folderId: string | null };

/** Subject and folder pickers for where a file is saved. "No subject" is allowed. */
export function DestinationSelect({ value, onChange, idPrefix = "dest" }: { value: Destination; onChange: (value: Destination) => void; idPrefix?: string }) {
  const subjects = useSubjects();
  const folders = useAllFolders();
  const active = (subjects.data ?? []).filter((s) => !s.is_archived || s.id === value.subjectId);
  const options = buildFolderOptions((folders.data ?? []).filter((f) => f.subject_id === value.subjectId));

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-subject`}>Subject</Label>
        <Select value={value.subjectId ?? NONE} onValueChange={(v) => onChange({ subjectId: v === NONE ? null : v, folderId: null })}>
          <SelectTrigger id={`${idPrefix}-subject`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>No subject</SelectItem>
            {active.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-folder`}>Folder</Label>
        <Select
          value={value.folderId ?? ROOT}
          onValueChange={(v) => onChange({ ...value, folderId: v === ROOT ? null : v })}
          disabled={!value.subjectId}
        >
          <SelectTrigger id={`${idPrefix}-folder`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ROOT}>{value.subjectId ? "Subject (no folder)" : "—"}</SelectItem>
            {options.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                <span style={{ paddingLeft: f.depth * 12 }}>{f.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
