import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { confirmCheckout } from "@/lib/orders/checkout";
import { stripeGateway } from "@/lib/payments/stripe";

/**
 * Where Stripe sends a Customer back if a card's extra check needed a full redirect (most finish
 * inside the checkout page). Nothing in the address is believed: the payment's state comes from Stripe.
 */
export async function GET(request: NextRequest) {
  const gateway = stripeGateway();
  const checkoutId = request.nextUrl.searchParams.get("checkout") ?? "";
  const confirmed = gateway ? await confirmCheckout(checkoutId, gateway) : null;
  redirect(confirmed?.status === "paid" ? `/order/${confirmed.token}` : "/checkout?payment=failed");
}
