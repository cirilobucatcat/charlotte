/*
 * Charlotte is a concept shop: checkout runs with Stripe test keys or not at all (ADR-0005). This is
 * the one place keys are read, and it accepts only the test prefixes, so a live key, or anything
 * unrecognised, leaves checkout unavailable.
 */
export type StripeKeys =
  | { ok: true; secretKey: string; publishableKey: string }
  | { ok: false; reason: "missing" | "not-test-keys" };

export function stripeKeys(env: Record<string, string | undefined> = process.env): StripeKeys {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  const publishableKey = env.STRIPE_PUBLISHABLE_KEY?.trim();
  if (!secretKey || !publishableKey) return { ok: false, reason: "missing" };
  if (!/^(sk|rk)_test_/.test(secretKey) || !publishableKey.startsWith("pk_test_")) {
    return { ok: false, reason: "not-test-keys" };
  }
  return { ok: true, secretKey, publishableKey };
}
