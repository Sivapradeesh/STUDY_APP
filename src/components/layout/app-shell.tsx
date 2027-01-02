"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAuth } from "@/features/auth/auth-provider";
import { OnboardingGate } from "@/features/auth/onboarding-gate";
import { FocusSync } from "@/features/focus/active-session-indicator";
import { features } from "@/config/features";
import { AchievementAgent } from "@/features/achievements/hooks";
import { AppLock } from "@/features/security/app-lock-screen";
import { StorageCleanupAgent } from "@/features/documents/storage-cleanup-agent";
import { UploadPanel } from "@/features/documents/upload-panel";
import { PlannerReminderAgent } from "@/features/planner/reminder-agent";
import { NoteSyncAgent } from "@/features/notes/hooks";
import { ThemeSync } from "@/hooks/use-app-theme";
import { AppSidebar } from "./app-sidebar";
import { CommandPalette } from "./command-palette";
import { MobileNav } from "./mobile-nav";
import { ShellSkeleton } from "./shell-skeleton";
import { TopBar } from "./top-bar";

function readSidebarCookie(): boolean {
  if (typeof document === "undefined") return true;
  const match = document.cookie.match(/(?:^|; )sidebar_state=(true|false)/);
  return match ? match[1] === "true" : true;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "signed-out") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status !== "signed-in") return <ShellSkeleton />;
  return <SignedInShell>{children}</SignedInShell>;
}

function SignedInShell({ children }: { children: ReactNode }) {
  const [sidebarOpen] = useState(readSidebarCookie);

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-4 pb-28 sm:px-6 md:pb-12 lg:px-8">
          <OnboardingGate>{children}</OnboardingGate>
        </main>
      </SidebarInset>
      <MobileNav />
      <CommandPalette />
      <ThemeSync />
      <FocusSync />
      {features.notes && <NoteSyncAgent />}
      {features.documents && <UploadPanel />}
      <StorageCleanupAgent />
      {features.planner && <PlannerReminderAgent />}
      {features.achievements && <AchievementAgent />}
      <AppLock />
    </SidebarProvider>
  );
}
