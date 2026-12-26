"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/**
 * Registers /sw.js in production builds. The worker caches the app shell and
 * static assets only; it never stores API responses, documents or other
 * private data (see public/sw.js).
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        if (cancelled) return;
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              toast("A new version of Pulsera is ready", {
                action: { label: "Reload", onClick: () => window.location.reload() },
                duration: 15_000,
              });
            }
          });
        });
      })
      .catch(() => {
        // Registration fails in some private-browsing modes; the app still works online.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
