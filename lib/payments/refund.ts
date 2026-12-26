import Stripe from "stripe";
import type { RefundOutcome } from "./gateway";

/*
 * A full refund of a PaymentIntent, safe to ask for again. Stripe is asked what it already has
 * before anything is created, so a refund whose answer (or whose database write) was lost is found,
 * not repeated. Stripe itself never refunds more than was paid, which covers two requests at once.
 *
 * Only a `succeeded` refund counts as refunded (https://docs.stripe.com/refunds): a `pending` one
 * (say, the Stripe balance does not cover it yet) or a `requires_action` one can still fail.
 *
 * No idempotency key of our own: Stripe replays the first result kept under a key for 24 hours,
 * server errors included, which would block a later try. stripe-node adds a key to its own retries.
 */

type Refund = { status: string | null; amount: number };

/** The two calls of `stripe.refunds` used here. */
export type RefundsApi = {
  list(params: { payment_intent: string; limit: number }): Promise<{ data: Refund[] }>;
  create(params: { payment_intent: string }): Promise<Refund>;
};

/** A refund in one of these states gives no money back. */
const DEAD = ["failed", "canceled"];
const isDead = (refund: Refund) => DEAD.includes(refund.status ?? "");

/** What these refunds add up to, or null when more has to be asked for. */
function held(refunds: Refund[], amountCents: number): "refunded" | "pending" | null {
  const sum = (some: Refund[]) => some.reduce((total, refund) => total + refund.amount, 0);
  if (sum(refunds.filter((refund) => refund.status === "succeeded")) >= amountCents) return "refunded";
  return sum(refunds.filter((refund) => !isDead(refund))) >= amountCents ? "pending" : null;
}

export async function refundThroughStripe(
  refunds: RefundsApi,
  { paymentIntentId, amountCents, resume = false }: { paymentIntentId: string; amountCents: number; resume?: boolean },
): Promise<RefundOutcome> {
  const list = async () => (await refunds.list({ payment_intent: paymentIntentId, limit: 100 })).data;

  let before: Refund[];
  try {
    before = await list();
  } catch (error) {
    // This Stripe account has no such payment, so there is nothing it could have refunded.
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing") return "refused";
    throw error;
  }
  const already = held(before, amountCents);
  if (already) return already;
  // The refund that was being waited for came to nothing: say so, and ask again only when told to.
  if (resume && before.length > 0 && before.every(isDead)) return "failed";

  try {
    const refund = await refunds.create({ payment_intent: paymentIntentId });
    if (isDead(refund)) return "failed";
    // A new refund asks for whatever was left, so with it the payment is covered.
    return refund.status === "succeeded" && before.every((r) => isDead(r) || r.status === "succeeded")
      ? "refunded"
      : "pending";
  } catch (error) {
    // Only a definite "no" from Stripe is an answer. A lost connection or a server error is not.
    if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) throw error;
    return held(await list(), amountCents) ?? "refused";
  }
}
