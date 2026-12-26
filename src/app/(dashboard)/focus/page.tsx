import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { FocusRoom } from "@/features/focus/focus-room";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Focus Room" };

export default function FocusPage() {
  if (!features.focus) notFound();
  return (
    <Suspense fallback={<PageSkeleton cards={2} />}>
      <FocusRoom />
    </Suspense>
  );
}
