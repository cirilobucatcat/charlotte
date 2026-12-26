"use server";

import { parseCheckoutRequest } from "@/lib/checkout";
import { confirmCheckout, startCheckout, type Confirmed, type Started } from "@/lib/orders/checkout";
import { stripeGateway } from "@/lib/payments/stripe";

/*
 * Checkout's two server actions. Anyone may call them, so they take `unknown`, rebuild what they are
 * sent, and never accept an amount. Failures are logged without what the Customer typed.
 */
type Failed = { status: "unavailable" } | { status: "error" };

function logFailure(what: string, error: unknown) {
  // Only the error's kind: database errors can carry the values of the query, contact details included.
  console.error(`${what} failed: ${error instanceof Error ? error.name : "unknown error"}`);
}

export async function startCheckoutAction(input: unknown): Promise<Started | Failed> {
  const gateway = stripeGateway();
  if (!gateway) return { status: "unavailable" };
  const request = parseCheckoutRequest(input);
  if (!request) return { status: "error" };
  try {
    return await startCheckout(request, { gateway });
  } catch (error) {
    logFailure("Starting a checkout", error);
    return { status: "error" };
  }
}

export async function confirmCheckoutAction(checkoutId: unknown): Promise<Confirmed | Failed> {
  const gateway = stripeGateway();
  if (!gateway) return { status: "unavailable" };
  try {
    return await confirmCheckout(String(checkoutId), gateway);
  } catch (error) {
    logFailure("Confirming a checkout", error);
    return { status: "error" };
  }
}
