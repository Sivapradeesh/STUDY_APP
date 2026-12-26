import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { ShellSkeleton } from "@/components/layout/shell-skeleton";

/**
 * Signed-in area. The proxy already redirects visitors without a session; the
 * shell re-checks on the client and all data is fetched under row-level security.
 */
/**
 * Pages here render once the client has confirmed the session, and their data
 * is fetched in the browser under row-level security, so there is no server
 * render for Next.js to validate as an instant navigation.
 */
export const instant = false;

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
