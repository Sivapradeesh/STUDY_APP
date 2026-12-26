"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFocusStore } from "@/features/focus/focus-store";
import { useTimeZone } from "@/hooks/use-profile";
import { addDaysToKey, todayKey } from "@/lib/utilities/dates";

import { useTasks } from "./hooks";

const NO_TASK = "__none__";

/**
 * Picks the planner task a focus session counts towards. A link from the
 * planner (/focus?task=…) preselects the task and its subject.
 */
export function FocusTaskPicker() {
  const params = useSearchParams();
  const tasks = useTasks();
  const zone = useTimeZone();
  const taskId = useFocusStore((s) => s.taskId);
  const setTask = useFocusStore((s) => s.setTask);

  const linked = params.get("task");
  useEffect(() => {
    if (!linked || !tasks.data) return;
    const task = tasks.data.find((t) => t.id === linked);
    if (!task) return;
    useFocusStore.getState().setTask(task.id);
    if (task.subject_id) useFocusStore.getState().setSubject(task.subject_id);
  }, [linked, tasks.data]);

  const options = useMemo(() => {
    const soon = addDaysToKey(todayKey(zone), 7);
    return (tasks.data ?? [])
      .filter((t) => t.status !== "done" && (!t.due_date || t.due_date <= soon || t.recurrence_rule))
      .slice(0, 40);
  }, [tasks.data, zone]);
  const current = (tasks.data ?? []).find((t) => t.id === taskId && t.status !== "done") ?? null;

  if (!options.length && !current) return null;
  return (
    <div className="space-y-1.5">
      <Label htmlFor="focus-task" className="text-xs text-muted-foreground">
        Task
      </Label>
      <Select
        value={current?.id ?? NO_TASK}
        onValueChange={(v) => {
          if (v === NO_TASK) return setTask(null);
          setTask(v);
          const task = tasks.data?.find((t) => t.id === v);
          if (task?.subject_id) useFocusStore.getState().setSubject(task.subject_id);
        }}
      >
        <SelectTrigger id="focus-task" className="w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TASK}>No task</SelectItem>
          {(current && !options.includes(current) ? [current, ...options] : options).map((t) => (
            <SelectItem key={t.id} value={t.id}>
              <span className="block max-w-60 truncate">{t.title}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
