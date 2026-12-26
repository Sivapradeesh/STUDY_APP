"use client";

import { useEffect } from "react";

import { siteConfig } from "@/config/site";

/** Sets the tab title for client-loaded pages (for example a subject's name). */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = `${title} · ${siteConfig.name}`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
