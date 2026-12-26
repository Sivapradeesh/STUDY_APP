import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { AiPage } from "@/features/ai/ai-page";

/** Conversations load in the browser (private data), so navigation may show a loading state. */
export const instant = false;

export const metadata: Metadata = { title: "AI Assistant" };

export default function Page() {
  if (!features.ai) notFound();
  return (
    <Suspense fallback={<PageSkeleton cards={4} />}>
      <AiPage />
    </Suspense>
  );
}
