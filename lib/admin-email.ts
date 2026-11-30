/*
 * The sign-in form's email validation. Pure, so it is safe to import anywhere
 * and is covered by unit tests. The `admins` table stores addresses trimmed and
 * lower-cased, so every address is normalised the same way before it is looked up.
 */

export const EMAIL_REQUIRED = "Enter your email address.";
export const EMAIL_INVALID = "Enter a valid email address.";

/** The form `admins` stores: trimmed and lower-cased. */
export const normaliseEmail = (email: string) => email.trim().toLowerCase();

export type SignInEmail = { ok: true; email: string } | { ok: false; error: string };

// One "@", no spaces, and a dot in the domain. Supabase does the stricter check when it sends.
const SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** Validate what the sign-in form submitted (`FormData.get("email")`). */
export function parseSignInEmail(value: FormDataEntryValue | null): SignInEmail {
  if (typeof value !== "string" || value.trim() === "") return { ok: false, error: EMAIL_REQUIRED };
  const email = normaliseEmail(value);
  if (!SHAPE.test(email)) return { ok: false, error: EMAIL_INVALID };
  return { ok: true, email };
}
