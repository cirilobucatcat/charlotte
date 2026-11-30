import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authCookieOptions, supabaseEnv } from "./config";

/**
 * A Supabase client that reads and writes the session in the request's cookies.
 * Create one per request. Cookies can only be written from a server action or route
 * handler; when a Server Component triggers a refresh the write is skipped, and proxy.ts
 * has already refreshed the session by then.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: ignore, see above.
        }
      },
    },
  });
}
