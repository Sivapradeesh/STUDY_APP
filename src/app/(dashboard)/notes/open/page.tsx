import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { NoteScreenRoute } from "@/features/notes/note-screen";

/** Content loads in the browser (private data, offline copies), so navigation is allowed to show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "Note" };

/**
 * The note id is a query parameter (not a path segment) so that one cached copy
 * of this page can open any note offline.
 */
export default function NotePage() {
  if (!features.notes) notFound();
  return (
    <Suspense>
      <NoteScreenRoute />
    </Suspense>
  );
}
