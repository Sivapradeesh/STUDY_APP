import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/common/page-skeleton";
import { features } from "@/config/features";
import { PDF_TOOLS, getTool } from "@/features/pdf-tools/registry";
import { ToolScreen } from "@/features/pdf-tools/tool-screen";

/** Files are processed in the browser, so navigation is allowed to show a loading state. */
export const instant = false;

export function generateStaticParams() {
  return PDF_TOOLS.map((tool) => ({ tool: tool.id }));
}

export async function generateMetadata({ params }: PageProps<"/pdf-tools/[tool]">): Promise<Metadata> {
  const { tool } = await params;
  return { title: getTool(tool)?.title ?? "PDF tools" };
}

export default async function Page({ params }: PageProps<"/pdf-tools/[tool]">) {
  const { tool } = await params;
  if (!features.pdfTools || !getTool(tool)) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ToolScreen toolId={tool} />
    </Suspense>
  );
}
