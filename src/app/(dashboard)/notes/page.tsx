import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { NotesPage } from "@/features/notes/notes-page";

/** Content loads in the browser (private data, offline copies), so navigation is allowed to show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "Notes" };

export default function Page() {
  if (!features.notes) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NotesPage />
    </Suspense>
  );
}
