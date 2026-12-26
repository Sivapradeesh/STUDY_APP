import type { Metadata } from "next";
import { Suspense } from "react";

import { SubjectWorkspaceRoute, WorkspaceSkeleton } from "@/features/subjects/subject-workspace";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Subject" };

export default function Page() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <SubjectWorkspaceRoute />
    </Suspense>
  );
}
