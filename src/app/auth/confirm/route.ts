import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utilities/redirect";

const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

function redirectTo(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.nextUrl.origin));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/**
 * Verifies email links built from the `{{ .TokenHash }}` template variable.
 * These work on any device, unlike PKCE links (see DEVELOPMENT.md → Auth email templates).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  if (!tokenHash || !type || !OTP_TYPES.includes(type)) {
    return redirectTo(request, "/login?error=link_invalid");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return redirectTo(request, "/login?error=link_expired");

  const fallback = type === "recovery" ? "/update-password" : "/dashboard";
  return redirectTo(request, safeNextPath(params.get("next"), fallback));
}
