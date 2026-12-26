import "server-only";
import Stripe from "stripe";
import { confirmPayment } from "../orders/checkout";
import type { PaymentGateway } from "./gateway";

/*
 * Stripe's webhook makes the Order when the Customer's browser never came back to ask (a closed tab,
 * a lost connection). The signature proves the event is Stripe's; the payment is still read back
 * from Stripe before anything is written. Off (404) unless STRIPE_WEBHOOK_SECRET is set.
 */
export async function handleStripeWebhook(
  request: Request,
  { gateway, secret }: { gateway: PaymentGateway | null; secret: string | undefined },
): Promise<Response> {
  if (!gateway || !secret) return new Response("Not found", { status: 404 });
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(await request.text(), request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  if (event.livemode) return new Response("Test mode only", { status: 400 });
  // A failure here throws, which answers 500 and makes Stripe try again.
  if (event.type === "payment_intent.succeeded") await confirmPayment(event.data.object.id, gateway);
  return Response.json({ received: true });
}
