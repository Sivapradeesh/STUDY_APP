import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { AchievementsRoute } from "@/features/achievements/achievements-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Achievements" };

export default function Page() {
  if (!features.achievements) notFound();
  return (
    <Suspense>
      <AchievementsRoute />
    </Suspense>
  );
}
