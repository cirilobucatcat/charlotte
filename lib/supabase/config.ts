import type { CookieOptionsWithName } from "@supabase/ssr";

/*
 * Shared by the server client and proxy.ts. Auth only ever runs on the server
 * (server actions, the confirm route, proxy), so the Supabase URL and public key are not
 * NEXT_PUBLIC_: nothing in the browser bundle talks to Supabase.
 */

/** Admins stay signed in for 30 days from their last visit (proxy.ts renews the cookies). */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export function supabaseEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_ANON_KEY are not set. Copy .env.example to .env.local and fill them from `npx supabase status` (see the README).",
    );
  }
  return { url, key };
}

export const authCookieOptions: CookieOptionsWithName = {
  maxAge: SESSION_MAX_AGE,
  path: "/",
  sameSite: "lax",
  // Only server code reads the session, so the browser never needs to.
  httpOnly: true,
  // Plain http on localhost (including the browser tests' production build) cannot keep Secure cookies in WebKit.
  secure: process.env.VERCEL === "1",
};
