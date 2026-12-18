import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { normaliseEmail } from "./admin-email";
import { SIGN_IN_PATH } from "./admin-paths";
import { db } from "./db/client";
import { admins } from "./db/schema";
import { createClient } from "./supabase/server";

/** Whether `email` is in the `admins` table (it is trimmed and lower-cased first). */
export async function isApprovedAdmin(email: string): Promise<boolean> {
  const rows = await db.select({ email: admins.email }).from(admins).where(eq(admins.email, normaliseEmail(email))).limit(1);
  return rows.length > 0;
}

/**
 * The signed-in Admin, or null. This is the real gate: a session alone is not enough, the
 * session's verified email must also be in `admins`, so a session obtained by calling Supabase
 * directly gives no access. `getUser()` asks the auth server rather than trusting the cookie.
 *
 * `connection()` keeps the check out of prerendering and prefetching: with `partialPrefetching`
 * Next.js renders an admin page's shell ahead of time with the session cookies, and Supabase then
 * compares `Date.now()` with the token's expiry, which Next.js refuses while prerendering. The gate
 * must run for a real request anyway; never cache it (not even with "use cache: private"), or an
 * Admin removed from `admins` keeps access until that cache expires.
 */
export const getAdmin = cache(async (): Promise<{ email: string } | null> => {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user?.email || !user.email_confirmed_at) return null;
  const email = normaliseEmail(user.email);
  return (await isApprovedAdmin(email)) ? { email } : null;
});

/** Call first in every admin page and server action: sends anyone but an approved Admin to sign in. */
export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect(SIGN_IN_PATH);
  return admin;
}
