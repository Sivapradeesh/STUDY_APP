import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { SubjectsPage } from "@/features/subjects/subjects-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "My Subjects" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SubjectsPage />
    </Suspense>
  );
}
