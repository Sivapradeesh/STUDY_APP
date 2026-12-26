function resolveSiteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export const siteConfig = {
  name: "Pulsera",
  shortName: "Pulsera",
  tagline: "Keep your study rhythm.",
  description: "Pulsera keeps your subjects and study materials together in one calm, private workspace.",
  url: resolveSiteUrl(),
  themeColor: { light: "#f7fafa", dark: "#141a1f" },
} as const;
