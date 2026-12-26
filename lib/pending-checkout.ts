/*
 * The one checkout this device has tried to pay and not yet seen confirmed. It is sent with the next
 * attempt, so that a payment already made is never made twice, and it says which Bag lines to take
 * out once the confirmation page shows that it became an Order. Holds no personal details.
 */
const KEY = "charlotte:checkout";

export type PendingCheckout = { checkoutId: string; lineIds: string[] };

export function readPendingCheckout(): PendingCheckout | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as PendingCheckout | null;
    return typeof value?.checkoutId === "string" && Array.isArray(value.lineIds) ? value : null;
  } catch {
    return null;
  }
}

export function savePendingCheckout(pending: PendingCheckout) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // Storage can be full or blocked; checkout still works for this visit.
  }
}

export function clearPendingCheckout() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do.
  }
}
