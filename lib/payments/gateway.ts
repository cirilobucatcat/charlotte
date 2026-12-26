/*
 * What checkout and cancelling need from a payment provider, and nothing more. The one real implementation is
 * Stripe (lib/payments/stripe.ts); the database tests supply their own, so that Order creation can
 * be tested without a Stripe account. There is no other: the app never runs with a pretend one.
 */
export type Payment = {
  id: string;
  /** Stripe's PaymentIntent status. Only "succeeded" makes an Order. */
  status: string;
  amountCents: number;
  amountReceivedCents: number;
  currency: string;
  livemode: boolean;
  /** Given to the paying browser so that it can confirm this payment. */
  clientSecret: string | null;
};

/**
 * Only "refunded" means the money has gone back. "pending": a refund exists and may still succeed or
 * fail. "failed": the refund failed or was cancelled, and asking again makes a new one. "refused":
 * the provider holds no refund for this payment and would not make one.
 */
export type RefundOutcome = "refunded" | "pending" | "failed" | "refused";

export type PaymentGateway = {
  /** Safe to repeat for one `checkoutId`: the provider returns the payment it already made. */
  createPayment(input: { amountCents: number; currency: string; checkoutId: string }): Promise<Payment>;
  retrievePayment(id: string): Promise<Payment>;
  /**
   * Gives back the whole payment. Safe to repeat: a refund already made or under way is found, with
   * no second one. `resume` says an earlier try was left unfinished, so that a refund which has since
   * failed is reported before another is made. Throws when the outcome is unknown (a lost
   * connection, a server error).
   */
  refundPayment(input: { paymentIntentId: string; amountCents: number; resume?: boolean }): Promise<RefundOutcome>;
};
