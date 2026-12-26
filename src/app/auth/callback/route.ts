import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utilities/redirect";

function redirectTo(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.nextUrl.origin));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/**
 * Completes OAuth sign-in and email links that use the PKCE flow
 * (`?code=`). Email links that carry a `token_hash` go to /auth/confirm.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next"));
  const providerError = params.get("error_code") ?? params.get("error");

  if (providerError) {
    const code =
      providerError === "otp_expired"
        ? "link_expired"
        : /provider is not enabled|validation_failed/i.test(params.get("error_description") ?? "")
          ? "provider_disabled"
          : "oauth_failed";
    return redirectTo(request, `/login?error=${code}`);
  }

  const authCode = params.get("code");
  if (!authCode) return redirectTo(request, "/login?error=link_invalid");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(authCode);
  if (!error) return redirectTo(request, next);

  // The PKCE verifier lives in the browser that started the flow. An email link
  // opened elsewhere has still confirmed the address, so ask the user to sign in.
  const verifierMissing = /code verifier|code_verifier|both auth code and code verifier/i.test(error.message);
  return redirectTo(request, `/login?error=${verifierMissing ? "confirm_elsewhere" : "link_expired"}`);
}
