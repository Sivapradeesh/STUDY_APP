import type { Metadata } from "next";

import { ProfileSettings } from "@/features/settings/profile-settings";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return <ProfileSettings />;
}
