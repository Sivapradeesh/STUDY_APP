import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { features } from "@/config/features";
import { BookmarksRoute } from "@/features/bookmarks/bookmarks-page";

/** Private data loads in the browser after sign-in, so this page may show a loading state on navigation. */
export const instant = false;

export const metadata: Metadata = { title: "Bookmarks" };

/** Websites, YouTube videos and PDF pages; `?id=<bookmark>` highlights one. */
export default function Page() {
  if (!features.bookmarks) notFound();
  return (
    <Suspense>
      <BookmarksRoute />
    </Suspense>
  );
}
