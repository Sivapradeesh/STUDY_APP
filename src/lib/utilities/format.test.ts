import { describe, expect, it } from "vitest";

import { firstName, formatBytes, formatClock, formatDuration, initials, pluralize } from "./format";

describe("formatting", () => {
  it("formats durations", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(1500)).toBe("25m");
    expect(formatDuration(3725)).toBe("1h 2m");
    expect(formatDuration(7200)).toBe("2h");
  });

  it("formats clock time", () => {
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(-5)).toBe("00:00");
  });

  it("formats sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(50 * 1024 * 1024)).toBe("50 MB");
  });

  it("handles names", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("  ")).toBe("?");
    expect(firstName("Ada Lovelace")).toBe("Ada");
    expect(pluralize(1, "note")).toBe("1 note");
    expect(pluralize(2, "note")).toBe("2 notes");
  });
});
