import { localKey } from "@/lib/offline/local-data";

/**
 * App lock: a privacy screen for this device that asks for the device's own
 * fingerprint, face or PIN check (a WebAuthn platform authenticator with user
 * verification) before Pulsera is shown again.
 *
 * The check happens entirely on the device. Nothing about the fingerprint or face
 * reaches Pulsera, and no server is involved, so this protects an open session on
 * this device; it does not replace the account password. The setting lives under
 * the "pulsera:" storage prefix, which sign-out clears, so signing out (also the
 * fallback when unlocking fails) turns app lock off on this device.
 */
export type AppLockConfig = { credentialId: string; lockAfterMinutes: number };

export const LOCK_AFTER_OPTIONS = [
  { minutes: 0, label: "As soon as you switch away" },
  { minutes: 1, label: "After 1 minute away" },
  { minutes: 5, label: "After 5 minutes away" },
  { minutes: 15, label: "After 15 minutes away" },
  { minutes: 60, label: "After 1 hour away" },
] as const;

const CHANGE_EVENT = "pulsera:app-lock-change";
const LOCK_NOW_EVENT = "pulsera:app-lock-now";

export const appLockKey = (userId: string) => localKey(`app-lock:${userId}`);

export function parseAppLock(raw: string | null): AppLockConfig | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<AppLockConfig> | null;
    if (!value || typeof value.credentialId !== "string" || !value.credentialId) return null;
    const minutes = Number(value.lockAfterMinutes);
    return { credentialId: value.credentialId, lockAfterMinutes: Number.isFinite(minutes) && minutes >= 0 ? minutes : 5 };
  } catch {
    return null;
  }
}

export function readAppLockRaw(userId: string | null): string | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(appLockKey(userId));
  } catch {
    return null;
  }
}

export function writeAppLock(userId: string, config: AppLockConfig | null) {
  if (config) window.localStorage.setItem(appLockKey(userId), JSON.stringify(config));
  else window.localStorage.removeItem(appLockKey(userId));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeAppLock(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function lockNow() {
  window.dispatchEvent(new Event(LOCK_NOW_EVENT));
}

export function onLockNow(callback: () => void) {
  window.addEventListener(LOCK_NOW_EVENT, callback);
  return () => window.removeEventListener(LOCK_NOW_EVENT, callback);
}

/** True when this browser and device can check a fingerprint, face or PIN for this site. */
export async function isAppLockSupported(): Promise<boolean> {
  if (typeof window === "undefined" || !window.isSecureContext || typeof window.PublicKeyCredential === "undefined") return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export class AppLockError extends Error {}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

export function toBase64Url(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Whether authenticator data reports that the device verified the user (the UV flag, bit 2 of byte 32). */
export function userWasVerified(authenticatorData: ArrayBuffer | Uint8Array): boolean {
  const bytes = authenticatorData instanceof Uint8Array ? authenticatorData : new Uint8Array(authenticatorData);
  return bytes.length > 32 && (bytes[32] & 0x04) !== 0;
}

function friendlyError(error: unknown, action: "setup" | "unlock"): AppLockError {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") {
    return new AppLockError(action === "unlock" ? "Unlocking was cancelled or timed out. Try again." : "Setting up app lock was cancelled or timed out.");
  }
  if (name === "SecurityError") return new AppLockError("App lock needs a secure (https) connection.");
  if (name === "NotSupportedError") return new AppLockError("This device can't check a fingerprint, face or PIN for websites.");
  return new AppLockError(action === "unlock" ? "Your device couldn't confirm it's you. Try again." : "App lock couldn't be set up on this device.");
}

/** Registers a credential on this device's own authenticator; returns its id. */
export async function createAppLockCredential(): Promise<string> {
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: "Pulsera" },
        // A random handle and a generic name: nothing about the account is stored on the authenticator.
        user: { id: randomBytes(16), name: "Pulsera app lock", displayName: "Pulsera app lock" },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60_000,
        attestation: "none",
      },
    });
  } catch (error) {
    throw friendlyError(error, "setup");
  }
  if (!(credential instanceof PublicKeyCredential)) throw new AppLockError("App lock couldn't be set up on this device.");
  return toBase64Url(credential.rawId);
}

/** Asks the device to verify the user with the registered credential; throws AppLockError if it doesn't. */
export async function verifyAppLock(credentialId: string): Promise<void> {
  let assertion: Credential | null;
  try {
    assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: "public-key", id: fromBase64Url(credentialId), transports: ["internal"] }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
  } catch (error) {
    throw friendlyError(error, "unlock");
  }
  if (
    !(assertion instanceof PublicKeyCredential) ||
    toBase64Url(assertion.rawId) !== credentialId ||
    !userWasVerified((assertion.response as AuthenticatorAssertionResponse).authenticatorData)
  ) {
    throw new AppLockError("Your device couldn't confirm it's you. Try again.");
  }
}
