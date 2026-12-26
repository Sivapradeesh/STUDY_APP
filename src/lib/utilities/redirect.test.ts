import { describe, expect, it } from "vitest";

import { authErrorMessage, safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/subjects/abc?x=1")).toBe("/subjects/abc?x=1");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "subjects"])(
    "rejects %s",
    (next) => {
      expect(safeNextPath(next)).toBe("/dashboard");
    },
  );

  it("never sends people back to an auth page", () => {
    expect(safeNextPath("/login?next=/x")).toBe("/dashboard");
    expect(safeNextPath("/auth/callback")).toBe("/dashboard");
  });

  it("maps unknown error codes to a generic message", () => {
    expect(authErrorMessage("nope")).toMatch(/went wrong/);
    expect(authErrorMessage(null)).toBeNull();
  });
});
