import type { ReactNode } from "react";

import { PageHeader } from "@/components/common/page-header";
import { SettingsNav } from "@/features/settings/settings-nav";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Settings" description="Your profile, preferences and account." />
      <SettingsNav />
      <div className="mt-6">{children}</div>
    </div>
  );
}
