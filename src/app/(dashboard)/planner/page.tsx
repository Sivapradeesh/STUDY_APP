import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { PlannerPage } from "@/features/planner/planner-page";

/** Tasks and exams load in the browser after sign-in, so navigation may show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "Planner" };

export default function Page() {
  if (!features.planner) notFound();
  return (
    <Suspense fallback={<PageSkeleton cards={3} />}>
      <PlannerPage />
    </Suspense>
  );
}
