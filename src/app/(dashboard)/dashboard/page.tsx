import type { Metadata } from "next";

import { DashboardPage } from "@/features/dashboard/dashboard-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

export default function Page() {
  return <DashboardPage />;
}
