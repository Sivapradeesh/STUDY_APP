"use client";

import { Search } from "lucide-react";
import Link from "next/link";

import { LogoMark } from "@/components/brand/logo";
import { Kbd } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ActiveSessionPill } from "@/features/focus/active-session-indicator";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { useCommandPalette } from "./command-palette-store";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export function TopBar() {
  const openPalette = useCommandPalette((s) => s.setOpen);

  return (
    <header className="pt-safe sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
        <SidebarTrigger className="hidden md:inline-flex" />
        <Link href="/dashboard" className="md:hidden" aria-label="Pulsera home">
          <LogoMark className="size-7" />
        </Link>

        <button
          type="button"
          onClick={() => openPalette(true)}
          className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted sm:max-w-md"
        >
          <Search className="size-4 shrink-0" />
          <span className="truncate">Search subjects, notes, files…</span>
          <Kbd className="ml-auto hidden sm:inline-flex">Ctrl K</Kbd>
        </button>

        <div className="ml-auto flex items-center gap-1">
          <ActiveSessionPill />
          <NotificationBell />
          <ThemeToggle className="hidden sm:inline-flex" />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
