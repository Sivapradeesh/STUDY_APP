import type { MetadataRoute } from "next";

import { features, type FeatureKey } from "@/config/features";
import { siteConfig } from "@/config/site";

const SHORTCUTS: { name: string; short_name: string; url: string; feature: FeatureKey }[] = [
  { name: "Start a focus session", short_name: "Focus", url: "/focus", feature: "focus" },
  { name: "Planner", short_name: "Planner", url: "/planner", feature: "planner" },
  { name: "My subjects", short_name: "Subjects", url: "/subjects", feature: "subjects" },
  { name: "New note", short_name: "Note", url: "/notes?new=1", feature: "notes" },
  { name: "Scan a document", short_name: "Scan", url: "/scan", feature: "scanner" },
];

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: siteConfig.name,
    short_name: siteConfig.shortName,
    description: siteConfig.description,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: siteConfig.themeColor.light,
    theme_color: siteConfig.themeColor.light,
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    // Only modules that are built, so every shortcut opens a working page.
    shortcuts: SHORTCUTS.filter((shortcut) => features[shortcut.feature]).map(({ name, short_name, url }) => ({
      name,
      short_name,
      url,
      icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
    })),
  };
}
