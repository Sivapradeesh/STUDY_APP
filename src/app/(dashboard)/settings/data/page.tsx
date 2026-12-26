import type { Metadata } from "next";

import { DataSettings } from "@/features/settings/data-settings";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Data and privacy" };

export default function Page() {
  return <DataSettings />;
}
