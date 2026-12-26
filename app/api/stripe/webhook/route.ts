import { stripeGateway } from "@/lib/payments/stripe";
import { handleStripeWebhook } from "@/lib/payments/webhook";

export async function POST(request: Request) {
  return handleStripeWebhook(request, { gateway: stripeGateway(), secret: process.env.STRIPE_WEBHOOK_SECRET });
}
