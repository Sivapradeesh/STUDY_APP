import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { JournalRoute } from "@/features/journal/journal-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Journal" };

/** One entry per day; `?date=yyyy-mm-dd` or `?entry=<id>` opens a past day. */
export default function Page() {
  if (!features.journal) notFound();
  return (
    <Suspense>
      <JournalRoute />
    </Suspense>
  );
}
