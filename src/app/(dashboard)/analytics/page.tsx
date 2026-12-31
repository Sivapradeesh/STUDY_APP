import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { features } from "@/config/features";
import { AnalyticsPage } from "@/features/analytics/analytics-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Analytics" };

export default function Page() {
  if (!features.analytics) notFound();
  return <AnalyticsPage />;
}
