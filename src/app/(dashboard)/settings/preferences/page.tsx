import type { Metadata } from "next";

import { PreferencesSettings } from "@/features/settings/preferences-settings";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Preferences" };

export default function Page() {
  return <PreferencesSettings />;
}
