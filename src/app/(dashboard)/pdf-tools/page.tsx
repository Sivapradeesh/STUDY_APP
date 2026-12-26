import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { PdfToolsPage } from "@/features/pdf-tools/pdf-tools-page";

/** Content loads in the browser (private data), so navigation is allowed to show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "PDF tools" };

export default function Page() {
  if (!features.pdfTools) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PdfToolsPage />
    </Suspense>
  );
}
