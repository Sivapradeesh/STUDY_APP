import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { RecordingsRoute } from "@/features/recordings/recordings-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Recordings" };

export default function Page() {
  if (!features.recordings) notFound();
  return (
    <Suspense>
      <RecordingsRoute />
    </Suspense>
  );
}
