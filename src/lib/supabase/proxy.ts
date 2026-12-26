import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database";

/** Paths anyone can open. Everything else requires a signed-in user. */
const PUBLIC_PATHS = ["/", "/login", "/signup", "/forgot-password", "/offline", "/privacy", "/terms"];
const PUBLIC_PREFIXES = ["/auth/", "/api/"];
/** Signed-in users skip these and land in the app. */
const GUEST_ONLY_PATHS = ["/", "/login", "/signup"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Refreshes the Supabase session cookie on every request and protects app routes.
 * API routes are never redirected: they authenticate themselves and answer 401.
 */
export async function updateSession(request: NextRequest) {
  // Auth emails fall back to the Site URL when a redirect URL isn't allow-listed;
  // hand such codes to the callback instead of showing the landing page.
  if (request.nextUrl.pathname === "/" && (request.nextUrl.searchParams.has("code") || request.nextUrl.searchParams.has("token_hash"))) {
    const target = request.nextUrl.clone();
    target.pathname = request.nextUrl.searchParams.has("token_hash") ? "/auth/confirm" : "/auth/callback";
    return NextResponse.redirect(target);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([header, value]) => response.headers.set(header, value));
      },
    },
  });

  // Validates the JWT (and refreshes it when needed) before anything else runs.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  if (!signedIn && !isPublic(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return withCookies(NextResponse.redirect(loginUrl), response);
  }

  if (signedIn && GUEST_ONLY_PATHS.includes(pathname)) {
    const next = request.nextUrl.searchParams.get("next");
    const target = request.nextUrl.clone();
    target.pathname = next && next.startsWith("/") && !next.startsWith("//") ? next.split("?")[0] : "/dashboard";
    target.search = "";
    return withCookies(NextResponse.redirect(target), response);
  }

  return response;
}

/** Carries refreshed auth cookies and no-store headers over to a redirect. */
function withCookies(redirect: NextResponse, from: NextResponse) {
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  const cacheControl = from.headers.get("cache-control");
  if (cacheControl) redirect.headers.set("cache-control", cacheControl);
  return redirect;
}
