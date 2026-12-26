"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceStrict } from "date-fns";
import {
  Bell,
  BellOff,
  CalendarClock,
  CheckCheck,
  Info,
  Layers,
  ListTodo,
  Target,
  Timer,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useUserId } from "@/features/auth/auth-provider";
import { useNow } from "@/hooks/use-now";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage, unwrap } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import type { Tables } from "@/types/database";

type AppNotification = Tables<"notifications">;

const KIND_ICON: Record<string, LucideIcon> = {
  task_reminder: ListTodo,
  exam_reminder: CalendarClock,
  revision_reminder: Layers,
  session_complete: Timer,
  achievement: Trophy,
  challenge: Target,
  system: Info,
};

/** Shows a system notification for reminders that arrive while Pulsera is in the background. */
async function showSystemNotification(item: AppNotification) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted" || document.visibilityState === "visible") return;
  const options: NotificationOptions = {
    body: item.body ?? undefined,
    icon: "/icons/icon-192.png",
    tag: item.id,
    data: { url: item.url ?? "/dashboard" },
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(item.title, options);
    else new Notification(item.title, options);
  } catch {
    // Some browsers only allow notifications from a service worker; the in-app list still updates.
  }
}

export function NotificationBell() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const now = useNow();
  const [open, setOpen] = useState(false);

  const { data: items = [], isPending } = useQuery({
    queryKey: qk.notifications,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from("notifications")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(30),
      ),
    // Realtime pushes new rows; this is a fallback when the socket is unavailable.
    refetchInterval: 5 * 60_000,
  });

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: qk.notifications });
          void showSystemNotification(payload.new as AppNotification);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  const markRead = useMutation({
    mutationFn: async (ids: string[] | "all") => {
      const query = getSupabase().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId);
      const { error } = ids === "all" ? await query.is("read_at", null) : await query.in("id", ids);
      if (error) throw error;
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: qk.notifications });
      const previous = queryClient.getQueryData<AppNotification[]>(qk.notifications);
      const stamp = new Date().toISOString();
      queryClient.setQueryData<AppNotification[]>(qk.notifications, (list) =>
        list?.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, read_at: n.read_at ?? stamp } : n)),
      );
      return { previous };
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(qk.notifications, context.previous);
      toast.error(errorMessage(error));
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await getSupabase().from("notifications").delete().eq("id", id).eq("user_id", userId);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: qk.notifications });
      const previous = queryClient.getQueryData<AppNotification[]>(qk.notifications);
      queryClient.setQueryData<AppNotification[]>(qk.notifications, (list) => list?.filter((n) => n.id !== id));
      return { previous };
    },
    onError: (error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(qk.notifications, context.previous);
      toast.error(errorMessage(error));
    },
  });

  const unread = items.filter((n) => !n.read_at).length;

  function openItem(item: AppNotification) {
    if (!item.read_at) markRead.mutate([item.id]);
    if (item.url) {
      setOpen(false);
      router.push(item.url);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell />
          {unread > 0 && (
            <span className="tabular absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-ember px-1 text-[10px] leading-4 font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <Button variant="ghost" size="sm" disabled={unread === 0 || markRead.isPending} onClick={() => markRead.mutate("all")}>
            <CheckCheck /> Mark all read
          </Button>
        </div>
        {isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <BellOff className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">You&apos;re all caught up</p>
            <p className="text-xs text-muted-foreground">Reminders for tasks, exams and revision appear here.</p>
          </div>
        ) : (
          <ScrollArea className="max-h-[min(70vh,26rem)]">
            <ul className="divide-y">
              {items.map((item) => {
                const Icon = KIND_ICON[item.kind] ?? Info;
                return (
                  <li key={item.id} className={cn("group relative flex gap-3 px-4 py-3", !item.read_at && "bg-primary/5")}>
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="size-4" />
                    </span>
                    <button type="button" onClick={() => openItem(item)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      {item.body && <span className="line-clamp-2 block text-xs text-muted-foreground">{item.body}</span>}
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {now ? `${formatDistanceStrict(new Date(item.created_at), now)} ago` : ""}
                      </span>
                    </button>
                    {!item.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label="Dismiss notification"
                      onClick={() => remove.mutate(item.id)}
                    >
                      <X />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  );
}
