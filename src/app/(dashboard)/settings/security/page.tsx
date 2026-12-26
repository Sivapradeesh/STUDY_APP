import type { Metadata } from "next";

import { SecuritySettings } from "@/features/settings/security-settings";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Sign-in and security" };

export default function Page() {
  return <SecuritySettings />;
}
