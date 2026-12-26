import { describe, expect, it } from "vitest";
import { stripeKeys } from "./stripe-keys";

const test = { STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_PUBLISHABLE_KEY: "pk_test_abc" };

describe("stripeKeys", () => {
  it("accepts a pair of test keys, restricted ones included", () => {
    expect(stripeKeys(test)).toEqual({ ok: true, secretKey: "sk_test_abc", publishableKey: "pk_test_abc" });
    expect(stripeKeys({ ...test, STRIPE_SECRET_KEY: "rk_test_abc" }).ok).toBe(true);
  });

  it.each([
    { STRIPE_SECRET_KEY: "sk_live_abc", STRIPE_PUBLISHABLE_KEY: "pk_live_abc" },
    { ...test, STRIPE_SECRET_KEY: "sk_live_abc" },
    { ...test, STRIPE_SECRET_KEY: "rk_live_abc" },
    { ...test, STRIPE_PUBLISHABLE_KEY: "pk_live_abc" },
    { ...test, STRIPE_SECRET_KEY: "something-else" },
  ])("refuses anything that is not a test key: %o", (env) => {
    expect(stripeKeys(env)).toEqual({ ok: false, reason: "not-test-keys" });
  });

  it("says when keys are missing", () => {
    expect(stripeKeys({})).toEqual({ ok: false, reason: "missing" });
    expect(stripeKeys({ STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_PUBLISHABLE_KEY: "" })).toEqual({ ok: false, reason: "missing" });
  });
});
