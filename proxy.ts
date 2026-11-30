import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { CONFIRM_PATH, SIGN_IN_PATH } from "@/lib/admin-paths";
import { authCookieOptions, supabaseEnv } from "@/lib/supabase/config";

/*
 * Runs on /admin only. It does two things:
 *
 * 1. Keeps the session fresh: refreshes an expired token, and renews the session cookies on every
 *    visit so the 30 days count from the last visit.
 * 2. A quick, optimistic redirect for page visits with no session at all. It does not know who the
 *    Admins are, so it is not the gate: every admin page and action calls requireAdmin()
 *    (lib/admin.ts), which checks the `admins` table.
 *
 * Server actions are POSTs to the page's own path. They are let through: answered here with a plain
 * HTTP redirect, the browser's fetch follows it and Next's client never learns it should navigate,
 * so the page just hangs. The action's requireAdmin() redirects in a form the client understands.
 */
const OPEN_PATHS = [SIGN_IN_PATH, CONFIRM_PATH];
const isPageVisit = (request: NextRequest) => request.method === "GET" || request.method === "HEAD";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const written = new Set<string>();

  const { url, key } = supabaseEnv();
  const supabase = createServerClient(url, key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
          written.add(name);
        }
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });

  // Refreshes the token when it has expired (and writes the new cookies through setAll above).
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims;

  if (signedIn) {
    // Slide the 30 days: re-issue the session cookies this request did not already rewrite.
    for (const { name, value } of request.cookies.getAll()) {
      if (!name.startsWith("sb-") || name.includes("code-verifier") || written.has(name)) continue;
      response.cookies.set(name, value, authCookieOptions);
    }
  } else if (isPageVisit(request) && !OPEN_PATHS.includes(request.nextUrl.pathname)) {
    const redirect = NextResponse.redirect(new URL(SIGN_IN_PATH, request.url));
    // Keep any cookies this request cleared (an expired session), and never let a CDN cache it.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
