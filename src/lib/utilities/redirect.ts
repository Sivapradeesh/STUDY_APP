/** Only same-site paths may be used as a post-login destination (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/^\/(login|signup|forgot-password)(\/|\?|$)/.test(next)) return fallback;
  if (next.startsWith("/auth/")) return fallback;
  return next;
}

/** Messages for the `error` codes the auth routes put in the URL (never raw provider text). */
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  link_expired: "That link has expired or was already used. Request a new one.",
  link_invalid: "That link isn't valid. Request a new one.",
  oauth_failed: "Sign-in with Google didn't complete. Try again.",
  provider_disabled: "Google sign-in isn't set up for this app yet. Use email and password.",
  confirm_elsewhere: "Your email is confirmed. Sign in to continue.",
  session_missing: "Please sign in again to continue.",
  unknown: "Something went wrong signing you in. Try again.",
};

export function authErrorMessage(code: string | null | undefined) {
  if (!code) return null;
  return AUTH_ERROR_MESSAGES[code] ?? AUTH_ERROR_MESSAGES.unknown;
}
