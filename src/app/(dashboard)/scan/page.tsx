import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { ScannerPage } from "@/features/scanner/scanner-page";

/** Uses the camera and files on the device, so navigation is allowed to show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "Scan" };

export default function Page() {
  if (!features.scanner) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ScannerPage />
    </Suspense>
  );
}
