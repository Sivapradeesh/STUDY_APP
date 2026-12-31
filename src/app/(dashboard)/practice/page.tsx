import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { PracticeRoute } from "@/features/practice/practice-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Practice tests" };

/** The test list, or one test with `?test=<id>`. */
export default function Page() {
  if (!features.practice) notFound();
  return (
    <Suspense>
      <PracticeRoute />
    </Suspense>
  );
}
