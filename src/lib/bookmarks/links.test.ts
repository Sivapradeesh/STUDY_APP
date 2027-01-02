import { describe, expect, it } from "vitest";

import { formatStart, normaliseUrl, parseStart, parseYouTube, siteName, youTubeEmbedUrl } from "./links";

describe("bookmark links", () => {
  it("normalises web addresses and refuses other schemes", () => {
    expect(normaliseUrl("example.com/page")).toBe("https://example.com/page");
    expect(normaliseUrl(" https://en.wikipedia.org/wiki/Cloud ")).toBe("https://en.wikipedia.org/wiki/Cloud");
    expect(normaliseUrl("javascript:alert(1)")).toBeNull();
    expect(normaliseUrl("ftp://files.example.com")).toBeNull();
    expect(normaliseUrl("not a url")).toBeNull();
    expect(normaliseUrl("")).toBeNull();
  });

  it("reads start times", () => {
    expect(parseStart("90")).toBe(90);
    expect(parseStart("1m30s")).toBe(90);
    expect(parseStart("1h2m3s")).toBe(3723);
    expect(parseStart("abc")).toBeNull();
    expect(parseStart(null)).toBeNull();
  });

  it("recognises YouTube links in their common shapes", () => {
    expect(parseYouTube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m5s")).toEqual({ id: "dQw4w9WgXcQ", start: 65 });
    expect(parseYouTube("youtu.be/dQw4w9WgXcQ?t=42")).toEqual({ id: "dQw4w9WgXcQ", start: 42 });
    expect(parseYouTube("https://m.youtube.com/shorts/dQw4w9WgXcQ")).toEqual({ id: "dQw4w9WgXcQ", start: null });
    expect(parseYouTube("https://www.youtube.com/embed/dQw4w9WgXcQ?start=10")).toEqual({ id: "dQw4w9WgXcQ", start: 10 });
    expect(parseYouTube("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(parseYouTube("https://vimeo.com/123")).toBeNull();
  });

  it("builds privacy-friendly embeds and labels", () => {
    expect(youTubeEmbedUrl("dQw4w9WgXcQ", 30)).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=30");
    expect(siteName("https://www.example.com/a")).toBe("example.com");
    expect(formatStart(65)).toBe("1:05");
    expect(formatStart(3723)).toBe("1:02:03");
  });
});
