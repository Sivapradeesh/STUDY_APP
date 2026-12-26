import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { DocumentViewerRoute } from "@/features/documents/document-viewer";

/** Content loads in the browser (private data, offline copies), so navigation is allowed to show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "Document" };

/** The id is a query parameter so one cached copy of this page can open any offline document. */
export default function Page() {
  if (!features.documents) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DocumentViewerRoute />
    </Suspense>
  );
}
