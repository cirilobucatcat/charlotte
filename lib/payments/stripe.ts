import "server-only";
import Stripe from "stripe";
import { stripeKeys } from "../stripe-keys";
import type { Payment, PaymentGateway } from "./gateway";
import { refundThroughStripe } from "./refund";

/** A Stripe client, or null when there are no test keys. A live key never gets this far. */
export function stripeClient(): Stripe | null {
  const keys = stripeKeys();
  return keys.ok ? new Stripe(keys.secretKey, { timeout: 10_000, maxNetworkRetries: 2 }) : null;
}

const toPayment = (intent: Stripe.PaymentIntent): Payment => ({
  id: intent.id,
  status: intent.status,
  amountCents: intent.amount,
  amountReceivedCents: intent.amount_received,
  currency: intent.currency,
  livemode: intent.livemode,
  clientSecret: intent.client_secret,
});

/** The real gateway: Stripe PaymentIntents, cards only. Null when checkout is unavailable. */
export function stripeGateway(): PaymentGateway | null {
  const stripe = stripeClient();
  if (!stripe) return null;
  return {
    async createPayment({ amountCents, currency, checkoutId }) {
      const intent = await stripe.paymentIntents.create(
        {
          amount: amountCents,
          currency,
          // The checkout page's Payment Element asks for the same list.
          allowed_payment_method_types: ["card"],
          // No personal details: they stay in our database, which forgets them after 30 days.
          metadata: { checkout_id: checkoutId },
          description: "Charlotte concept shop (test)",
        },
        { idempotencyKey: `charlotte-checkout-${checkoutId}` },
      );
      return toPayment(intent);
    },
    async retrievePayment(id) {
      return toPayment(await stripe.paymentIntents.retrieve(id));
    },
    async refundPayment(input) {
      return refundThroughStripe(stripe.refunds, input);
    },
  };
}
