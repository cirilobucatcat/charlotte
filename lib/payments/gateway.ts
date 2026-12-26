/*
 * What checkout needs from a payment provider, and nothing more. The one real implementation is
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

export type PaymentGateway = {
  /** Safe to repeat for one `checkoutId`: the provider returns the payment it already made. */
  createPayment(input: { amountCents: number; currency: string; checkoutId: string }): Promise<Payment>;
  retrievePayment(id: string): Promise<Payment>;
};
