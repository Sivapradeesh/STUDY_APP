"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useUserId } from "@/features/auth/auth-provider";
import { useTimeZone } from "@/hooks/use-profile";
import { nextReminder } from "@/lib/planner/agenda";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { todayKey } from "@/lib/utilities/dates";
import { listCompletions, listTasks } from "@/services/planner";

const EVERY = 30 * 60_000;

/**
 * Reminders are sent by the server once per task. For repeating tasks this
 * moves the reminder on to the next occurrence, whenever Pulsera is open.
 */
export function PlannerReminderAgent() {
  const userId = useUserId();
  const zone = useTimeZone();
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const supabase = getSupabase();
        const tasks = (await listTasks(supabase, userId)).filter((t) => t.recurrence_rule && t.reminder_offset_minutes != null);
        if (!tasks.length || cancelled) return;
        const completions = await listCompletions(supabase, userId);
        const now = new Date();
        const today = todayKey(zone);
        let changed = false;
        for (const task of tasks) {
          const next = nextReminder(task, completions, now, zone, today);
          if (!next || cancelled) continue;
          await supabase.from("tasks").update({ reminder_at: next }).eq("id", task.id);
          changed = true;
        }
        if (changed) void queryClient.invalidateQueries({ queryKey: qk.tasks });
      } catch {
        // Tried again on the next round.
      }
    }
    const first = window.setTimeout(run, 10_000);
    const timer = window.setInterval(run, EVERY);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [userId, zone, queryClient]);

  return null;
}
