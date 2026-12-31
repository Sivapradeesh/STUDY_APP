import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { TakeTestRoute } from "@/features/practice/take-test";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Take a test" };

/** Takes the test given by `?test=<id>`. */
export default function Page() {
  if (!features.practice) notFound();
  return (
    <Suspense>
      <TakeTestRoute />
    </Suspense>
  );
}
