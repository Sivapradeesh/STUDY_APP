import { describe, expect, it } from "vitest";

import { fromBase64Url, parseAppLock, toBase64Url, userWasVerified } from "./app-lock";

describe("app lock helpers", () => {
  it("reads only well-formed settings", () => {
    expect(parseAppLock(null)).toBeNull();
    expect(parseAppLock("not json")).toBeNull();
    expect(parseAppLock(JSON.stringify({ lockAfterMinutes: 5 }))).toBeNull();
    expect(parseAppLock(JSON.stringify({ credentialId: "abc", lockAfterMinutes: 15 }))).toEqual({ credentialId: "abc", lockAfterMinutes: 15 });
    expect(parseAppLock(JSON.stringify({ credentialId: "abc", lockAfterMinutes: -3 }))).toEqual({ credentialId: "abc", lockAfterMinutes: 5 });
    expect(parseAppLock(JSON.stringify({ credentialId: "abc", lockAfterMinutes: 0 }))).toEqual({ credentialId: "abc", lockAfterMinutes: 0 });
  });

  it("round-trips credential ids through base64url", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255, 62, 63]);
    const text = toBase64Url(bytes);
    expect(text).not.toMatch(/[+/=]/);
    expect(Array.from(fromBase64Url(text))).toEqual(Array.from(bytes));
    expect(toBase64Url(fromBase64Url("AQIDBA"))).toBe("AQIDBA");
  });

  it("requires the user-verified flag in authenticator data", () => {
    const data = new Uint8Array(37);
    data[32] = 0x01; // user present only
    expect(userWasVerified(data)).toBe(false);
    data[32] = 0x05; // present and verified
    expect(userWasVerified(data)).toBe(true);
    expect(userWasVerified(new Uint8Array(10))).toBe(false);
  });
});
