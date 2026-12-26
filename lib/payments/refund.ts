import Stripe from "stripe";
import type { RefundOutcome } from "./gateway";

/*
 * A full refund of a PaymentIntent, safe to ask for again. Stripe is asked what it already has
 * before anything is created, so a refund whose answer (or whose database write) was lost is found,
 * not repeated. Stripe itself never refunds more than was paid, which covers two requests at once.
 *
 * No idempotency key of our own: Stripe replays the first result kept under a key for 24 hours,
 * server errors included, which would block a later try. stripe-node adds a key to its own retries.
 */

/** The two calls of `stripe.refunds` used here. */
export type RefundsApi = {
  list(params: { payment_intent: string; limit: number }): Promise<{ data: { status: string | null; amount: number }[] }>;
  create(params: { payment_intent: string }): Promise<{ status: string | null }>;
};

/** A refund in one of these states gives no money back. */
const DEAD = ["failed", "canceled"];

export async function refundThroughStripe(
  refunds: RefundsApi,
  { paymentIntentId, amountCents }: { paymentIntentId: string; amountCents: number },
): Promise<RefundOutcome> {
  const alreadyRefunded = async () => {
    const { data } = await refunds.list({ payment_intent: paymentIntentId, limit: 100 });
    const live = data.filter((refund) => !DEAD.includes(refund.status ?? ""));
    return live.reduce((total, refund) => total + refund.amount, 0) >= amountCents;
  };

  try {
    if (await alreadyRefunded()) return "refunded";
  } catch (error) {
    // This Stripe account has no such payment, so there is nothing it could have refunded.
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing") return "refused";
    throw error;
  }

  try {
    const refund = await refunds.create({ payment_intent: paymentIntentId });
    return DEAD.includes(refund.status ?? "") ? "refused" : "refunded";
  } catch (error) {
    // Only a definite "no" from Stripe is an answer. A lost connection or a server error is not.
    if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) throw error;
    return (await alreadyRefunded()) ? "refunded" : "refused";
  }
}
