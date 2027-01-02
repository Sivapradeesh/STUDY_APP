import type { Metadata } from "next";

import { StorageSettings } from "@/features/settings/storage-settings";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Storage" };

export default function Page() {
  return <StorageSettings />;
}
