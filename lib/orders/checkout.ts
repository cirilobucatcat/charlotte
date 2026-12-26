import "server-only";
import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import type { BagCatalogue } from "../bag";
import { toBagProduct } from "../catalogue";
import { loadCatalogue } from "../catalogue-read";
import { CURRENCY, detailsErrors, isCheckoutId, MIN_CHARGE_CENTS, priceCheckout, type CheckoutRequest, type DetailsErrors } from "../checkout";
import { db } from "../db/client";
import { checkouts, orderLines, orders, type CheckoutSnapshot } from "../db/schema";
import type { Payment, PaymentGateway } from "../payments/gateway";
import { shopToday } from "../schedule";

/*
 * From a Bag to an Order (ADR-0005). The server works out what is owed from the catalogue as it is
 * now, fixes that in a `checkouts` row, and asks the gateway for a payment of that amount. The row
 * becomes an Order only when the gateway itself says the payment succeeded, in one transaction that
 * locks the row, so repeated and concurrent confirmations make exactly one Order.
 */

export type Confirmed =
  | { status: "paid"; token: string }
  /** The payment has not succeeded (declined, abandoned, or still under way). */
  | { status: "unpaid" }
  /** The payment is not the one this checkout asked for: no Order. */
  | { status: "refused" }
  | { status: "unknown" };

export type Started =
  | { status: "pay"; checkoutId: string; clientSecret: string; totalCents: number }
  | { status: "paid"; checkoutId: string; token: string }
  | { status: "invalid"; errors: DetailsErrors }
  | { status: "changed"; changes: string[]; catalogue: BagCatalogue };

/** Payments that can still be confirmed with a card. */
const REUSABLE = ["requires_payment_method", "requires_confirmation", "requires_action"];

async function orderTokenFor(where: ReturnType<typeof eq>) {
  const [order] = await db.select({ token: orders.token }).from(orders).where(where);
  return order?.token ?? null;
}

/** JSON with sorted keys: `jsonb` does not keep the order they were written in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}

export async function startCheckout(
  request: CheckoutRequest,
  { gateway, now = new Date() }: { gateway: PaymentGateway; now?: Date },
): Promise<Started> {
  const { details, lines, previousCheckoutId } = request;

  // Before anything else: was the last attempt paid after all (a lost response, a closed tab)?
  let previous: { id: string; snapshot: CheckoutSnapshot; payment: Payment } | null = null;
  if (previousCheckoutId) {
    const confirmed = await confirmCheckout(previousCheckoutId, gateway);
    if (confirmed.status === "paid") return { ...confirmed, checkoutId: previousCheckoutId };
    const [row] = await db.select().from(checkouts).where(eq(checkouts.id, previousCheckoutId));
    if (row?.paymentIntentId) {
      previous = { id: row.id, snapshot: row.snapshot, payment: await gateway.retrievePayment(row.paymentIntentId) };
    }
  }

  const errors = detailsErrors(details, shopToday(now));
  if (Object.keys(errors).length > 0) return { status: "invalid", errors };

  const catalogue = (await loadCatalogue()).products.map(toBagProduct);
  const priced = priceCheckout(lines, catalogue, details.fulfilment);
  if (!priced.ok) return { status: "changed", changes: priced.changes, catalogue };
  if (priced.totalCents < MIN_CHARGE_CENTS) {
    return { status: "changed", changes: ["This total is too small to pay by card."], catalogue };
  }

  const snapshot: CheckoutSnapshot = {
    customerName: details.name.trim(),
    email: details.email.trim(),
    phone: details.phone.trim(),
    fulfilment: details.fulfilment,
    address: details.fulfilment === "delivery" ? details.address.trim() : null,
    date: details.date,
    windowStart: details.window!,
    lines: priced.lines,
    subtotalCents: priced.subtotalCents,
    deliveryFeeCents: priced.feeCents,
    totalCents: priced.totalCents,
  };

  // Nothing changed since the card was declined: try the same payment again.
  if (
    previous?.payment.clientSecret &&
    REUSABLE.includes(previous.payment.status) &&
    canonical(previous.snapshot) === canonical(snapshot)
  ) {
    return {
      status: "pay",
      checkoutId: previous.id,
      clientSecret: previous.payment.clientSecret,
      totalCents: snapshot.totalCents,
    };
  }

  const [{ id }] = await db.insert(checkouts).values({ snapshot }).returning({ id: checkouts.id });
  const payment = await gateway.createPayment({ amountCents: snapshot.totalCents, currency: CURRENCY, checkoutId: id });
  if (payment.livemode || !payment.clientSecret) throw new Error("Checkout needs a test-mode payment.");
  await db.update(checkouts).set({ paymentIntentId: payment.id }).where(eq(checkouts.id, id));
  return { status: "pay", checkoutId: id, clientSecret: payment.clientSecret, totalCents: snapshot.totalCents };
}

export async function confirmCheckout(checkoutId: string, gateway: PaymentGateway): Promise<Confirmed> {
  if (!isCheckoutId(checkoutId)) return { status: "unknown" };
  const existing = () => orderTokenFor(eq(orders.checkoutId, checkoutId));
  const paid = async (): Promise<Confirmed> => {
    const token = await existing();
    return token ? { status: "paid", token } : { status: "unknown" };
  };

  const [row] = await db.select().from(checkouts).where(eq(checkouts.id, checkoutId));
  if (!row?.paymentIntentId) return paid();

  // Ask the gateway, never the browser. Outside the transaction: no lock is held while it answers.
  const payment = await gateway.retrievePayment(row.paymentIntentId);
  if (payment.status !== "succeeded") return { status: "unpaid" };
  if (
    payment.livemode ||
    payment.currency !== CURRENCY ||
    payment.amountReceivedCents !== row.snapshot.totalCents ||
    payment.amountCents !== row.snapshot.totalCents
  ) {
    console.error(`Refused payment ${payment.id}: it does not match checkout ${checkoutId}.`);
    return { status: "refused" };
  }

  const token = await db.transaction(async (tx) => {
    // Whoever gets the lock first makes the Order and removes the checkout; the rest find no row.
    const [locked] = await tx.select().from(checkouts).where(eq(checkouts.id, checkoutId)).for("update");
    if (!locked) return null;
    const { lines, ...order } = locked.snapshot;
    const [created] = await tx
      .insert(orders)
      .values({ ...order, checkoutId, paymentIntentId: payment.id, token: randomBytes(32).toString("base64url") })
      .returning({ id: orders.id, token: orders.token });
    await tx
      .insert(orderLines)
      .values(lines.map(({ slug, ...line }, position) => ({ ...line, productSlug: slug, orderId: created.id, position })));
    await tx.delete(checkouts).where(eq(checkouts.id, checkoutId));
    return created.token;
  });
  return token ? { status: "paid", token } : paid();
}

/** The same confirmation, starting from Stripe's webhook, which knows the payment and not the checkout. */
export async function confirmPayment(paymentIntentId: string, gateway: PaymentGateway): Promise<Confirmed> {
  const [row] = await db
    .select({ id: checkouts.id })
    .from(checkouts)
    .where(eq(checkouts.paymentIntentId, paymentIntentId));
  if (row) return confirmCheckout(row.id, gateway);
  const token = await orderTokenFor(eq(orders.paymentIntentId, paymentIntentId));
  return token ? { status: "paid", token } : { status: "unknown" };
}

/** What a confirmation token is made of: 32 random bytes. Anything else is not looked up. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type PlacedOrder = typeof orders.$inferSelect & { lines: (typeof orderLines.$inferSelect)[] };

/** An Order with its lines, in the order they were bought. */
export async function withLines(order: typeof orders.$inferSelect): Promise<PlacedOrder> {
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id)).orderBy(asc(orderLines.position));
  return { ...order, lines };
}

/** The one way to read an Order without being an Admin: by its confirmation token. */
export async function getOrderByToken(token: string): Promise<PlacedOrder | null> {
  if (!TOKEN.test(token)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.token, token));
  return order ? withLines(order) : null;
}
