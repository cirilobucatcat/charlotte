"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isApprovedAdmin } from "@/lib/admin";
import { parseSignInEmail } from "@/lib/admin-email";
import { CONFIRM_PATH, SIGN_IN_PATH } from "@/lib/admin-paths";
import { createClient } from "@/lib/supabase/server";

export type SignInState = {
  /** What was typed, so the field keeps it after the form submits. */
  email: string;
  /** Set when the address could not be used (empty or malformed). */
  error?: string;
  /** Set once a request was accepted. It never says whether the address is approved. */
  message?: string;
};

const NEUTRAL_MESSAGE = "If that address is approved, a sign-in link is on its way";

/** Where the emailed link lands, on the origin the Admin is using. */
async function confirmUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${h.get("origin") ?? `${proto}://${host}`}${CONFIRM_PATH}`;
}

/**
 * Emails a sign-in link, but only to addresses in `admins`. The answer is the same for approved
 * and unapproved addresses, so the form cannot be used to find out who the Admins are.
 */
export async function sendSignInLink(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const raw = formData.get("email");
  const parsed = parseSignInEmail(raw);
  if (!parsed.ok) return { email: typeof raw === "string" ? raw : "", error: parsed.error };

  if (await isApprovedAdmin(parsed.email)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.email,
      // A first-time Admin has no Supabase user yet; the admins table above is what lets them in.
      options: { shouldCreateUser: true, emailRedirectTo: await confirmUrl() },
    });
    // Say nothing different on failure (for example the one-email-a-minute limit): the page must
    // not reveal that the address is approved. The Admin can try again.
    if (error) console.error("Sending the sign-in link failed:", error.message);
  }
  return { email: parsed.email, message: NEUTRAL_MESSAGE };
}

/** Ends this browser's session only; other devices stay signed in. */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(SIGN_IN_PATH);
}
