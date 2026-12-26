"use client";

import { useEffect } from "react";
import { useCart } from "@/lib/cart";
import { clearPendingCheckout, readPendingCheckout } from "@/lib/pending-checkout";

/**
 * On the confirmation page: take what was just bought out of the Bag. Only the device that paid for
 * this Order has it pending, and only once, so opening the page again leaves a later Bag alone.
 */
export function OrderPlaced({ checkoutId }: { checkoutId: string | null }) {
  const { remove, hydrated } = useCart();
  useEffect(() => {
    if (!hydrated) return;
    const pending = readPendingCheckout();
    if (!pending || pending.checkoutId !== checkoutId) return;
    pending.lineIds.forEach(remove);
    clearPendingCheckout();
  }, [checkoutId, remove, hydrated]);
  return null;
}
