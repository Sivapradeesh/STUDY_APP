/**
 * Turns what a student pastes into a bookmark: a checked web address, and for
 * YouTube links the video id and start time (so the video can open at the
 * right moment).
 */

const MAX_URL = 2048;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** Adds https:// when missing and accepts only http(s) addresses. */
export function normaliseUrl(input: string): string | null {
  let text = input.trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    const result = url.toString();
    return result.length <= MAX_URL ? result : null;
  } catch {
    return null;
  }
}

/** "90", "90s", "1m30s", "1h2m3s" → seconds. */
export function parseStart(value: string | null | undefined): number | null {
  if (!value) return null;
  const text = value.trim().toLowerCase();
  if (/^\d+$/.test(text)) return Number(text);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text);
  if (!match || !(match[1] || match[2] || match[3])) return null;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}

export type YouTubeLink = { id: string; start: number | null };

export function parseYouTube(input: string): YouTubeLink | null {
  const normalised = normaliseUrl(input);
  if (!normalised) return null;
  const url = new URL(normalised);
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const [, section, value] = url.pathname.split("/");
      if (["shorts", "embed", "live", "v"].includes(section)) id = value ?? null;
    }
  }
  if (!id || !YOUTUBE_ID.test(id)) return null;
  return { id, start: parseStart(url.searchParams.get("t") ?? url.searchParams.get("start")) };
}

export function youTubeEmbedUrl(id: string, start?: number | null): string {
  const params = new URLSearchParams({ rel: "0" });
  if (start) params.set("start", String(start));
  return `https://www.youtube-nocookie.com/embed/${id}?${params}`;
}

export function youTubeWatchUrl(id: string, start?: number | null): string {
  return `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`;
}

export function youTubeThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/** "en.wikipedia.org" from a full address, for display. */
export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function formatStart(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
