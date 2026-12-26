import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { features } from "@/config/features";
import { TrashPage } from "@/features/trash/trash-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Recycle bin" };

export default function RecycleBinPage() {
  if (!features.trash) notFound();
  return <TrashPage />;
}
