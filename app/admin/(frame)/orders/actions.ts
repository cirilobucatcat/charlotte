"use server";

import { refresh } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { isOrderStage } from "@/lib/order-stages";
import { advanceOrder, cancelOrder, type OrderChange } from "@/lib/orders/admin";
import { stripeGateway } from "@/lib/payments/stripe";

/*
 * Changes to an Order. Each calls `requireAdmin()` before anything else. `refresh()` re-renders the
 * page whatever happened, so it shows the stage that is actually saved.
 */

export async function advanceOrderAction(id: string, to: string): Promise<OrderChange> {
  await requireAdmin();
  if (typeof id !== "string" || !isOrderStage(to)) return { error: "That step is not possible." };
  const result = await advanceOrder(id, to);
  refresh();
  return result;
}

export async function cancelOrderAction(id: string): Promise<OrderChange> {
  await requireAdmin();
  if (typeof id !== "string") return { error: "That step is not possible." };
  const result = await cancelOrder(id, stripeGateway());
  refresh();
  return result;
}
