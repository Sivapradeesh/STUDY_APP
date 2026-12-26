import type { Metadata } from "next";

import { LogoMark } from "@/components/brand/logo";
import { OfflineRetry } from "./retry";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 px-6 text-center">
      <LogoMark className="size-12" />
      <div className="max-w-sm space-y-2">
        <h1 className="text-2xl font-semibold">You&apos;re offline</h1>
        <p className="text-muted-foreground">
          This page hasn&apos;t been saved on this device yet. Pages you have already opened, and notes you
          edited here, keep working offline and sync when you reconnect.
        </p>
      </div>
      <OfflineRetry />
    </main>
  );
}
