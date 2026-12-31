import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { StudyRoute } from "@/features/flashcards/study-session";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Study flashcards" };

/** Studies one deck with `?deck=<id>`, or every deck without it. */
export default function Page() {
  if (!features.flashcards) notFound();
  return (
    <Suspense>
      <StudyRoute />
    </Suspense>
  );
}
