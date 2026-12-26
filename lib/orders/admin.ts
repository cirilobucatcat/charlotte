import "server-only";
import { and, asc, count, desc, eq, exists, gte, ilike, ne, or, sql, sum, type SQL } from "drizzle-orm";
import { db } from "../db/client";
import { categories, orderLines, orders, products, sizes } from "../db/schema";
import { STAGE_LABELS, canCancel, canMove, type OrderStage } from "../order-stages";
import type { PaymentGateway } from "../payments/gateway";
import type { PlacedOrder } from "./checkout";

/*
 * Orders as Charlotte's admin reads and changes them. Never cached. Every caller has already passed
 * `requireAdmin()` (lib/admin.ts); nothing here checks who is asking.
 */

export type OrderSummary = Pick<
  typeof orders.$inferSelect,
  "id" | "number" | "stage" | "isSample" | "customerName" | "date" | "windowStart" | "fulfilment" | "totalCents"
>;

const summary = {
  id: orders.id,
  number: orders.number,
  stage: orders.stage,
  isSample: orders.isSample,
  customerName: orders.customerName,
  date: orders.date,
  windowStart: orders.windowStart,
  fulfilment: orders.fulfilment,
  totalCents: orders.totalCents,
};

const newest = [desc(orders.createdAt), desc(orders.number)];

/** An Order's number as an Admin might type it: "1002", "#1002" or "Order 1002". */
const AS_NUMBER = /^(?:order\s*)?#?\s*(\d+)$/i;

/** The Orders whose Customer name holds the search, or whose number it is. */
function matching(search: string): SQL | undefined {
  const text = search.trim();
  if (!text) return undefined;
  // "%" and "_" are wildcards to `like`, and a Customer's name may hold them.
  const byName = ilike(orders.customerName, `%${text.replace(/[\\%_]/g, "\\$&")}%`);
  const number = Number(AS_NUMBER.exec(text)?.[1]);
  return isOrderNumber(number) ? or(byName, eq(orders.number, number)) : byName;
}

/** The column is a 32-bit integer: anything else is nobody's number. */
const isOrderNumber = (number: number) => Number.isInteger(number) && number >= 1 && number <= 2147483647;

/** Every Order, newest first, or only those at one stage and matching a search. */
export async function listOrders(
  stage: OrderStage | null,
  { search = "", limit }: { search?: string; limit?: number } = {},
): Promise<OrderSummary[]> {
  const query = db
    .select(summary)
    .from(orders)
    .where(and(stage ? eq(orders.stage, stage) : undefined, matching(search)))
    .orderBy(...newest);
  return limit ? query.limit(limit) : query;
}

export type AdminOrder = PlacedOrder;

/** One Order with its lines, by its number. */
export async function getOrder(number: number): Promise<AdminOrder | null> {
  if (!isOrderNumber(number)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.number, number));
  if (!order) return null;
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id)).orderBy(asc(orderLines.position));
  return { ...order, lines };
}

export type ProductToSee = { id: string; name: string; hidden: boolean };

export type Overview = {
  recent: OrderSummary[];
  /** Cancelled Orders count for nothing. "Week" is the last seven days. */
  sales: { allCents: number; allCount: number; weekCents: number; weekCount: number };
  soldOut: ProductToSee[];
  samplePrice: ProductToSee[];
};

async function salesSince(since: Date | null) {
  const [row] = await db
    .select({ cents: sum(orders.totalCents), count: count() })
    .from(orders)
    .where(and(ne(orders.stage, "cancelled"), since ? gte(orders.createdAt, since) : undefined));
  return { cents: Number(row.cents ?? 0), count: row.count };
}

export async function getOverview(now: Date = new Date()): Promise<Overview> {
  const toSee = (where: ReturnType<typeof eq>) =>
    db
      .select({ id: products.id, name: products.name, status: products.status })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(where)
      // The order the Products list shows them in.
      .orderBy(asc(categories.position), asc(products.position))
      .then((rows) => rows.map(({ id, name, status }) => ({ id, name, hidden: status === "hidden" })));

  const [recent, all, week, soldOut, samplePrice] = await Promise.all([
    listOrders(null, { limit: 5 }),
    salesSince(null),
    salesSince(new Date(now.getTime() - 7 * 86_400_000)),
    toSee(eq(products.status, "sold-out")),
    toSee(
      exists(
        db
          .select({ one: sql`1` })
          .from(sizes)
          .where(and(eq(sizes.productId, products.id), eq(sizes.isSamplePrice, true))),
      ),
    ),
  ]);
  return {
    recent,
    sales: { allCents: all.cents, allCount: all.count, weekCents: week.cents, weekCount: week.count },
    soldOut,
    samplePrice,
  };
}

/* Changes. Each is checked against the stage saved in the database, with the row locked. */

export type OrderChange = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MISSING = "This Order no longer exists.";
const NOT_REFUNDED = "The payment could not be refunded, so this Order is not Cancelled.";
const UNKNOWN_REFUND =
  "We could not confirm the refund, so this Order is not Cancelled yet. Cancel it again to finish: it will not be refunded twice.";
const PENDING_REFUND =
  "The refund is still being processed, so this Order is not Cancelled yet. Try again later: it will not be refunded twice.";
const FAILED_REFUND =
  "The refund failed, so this Order is not Cancelled. Cancel it again to ask for the refund again.";
const REFUND_UNDER_WAY = "A refund was started for this Order, so it can only be Cancelled.";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The Order as saved now, locked until the transaction ends so that two changes take turns. */
async function lock(tx: Transaction, id: string) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
  return order;
}

const notFrom = (stage: OrderStage) => `This Order is ${STAGE_LABELS[stage]} now, so that step is not possible.`;

/** One step forward: Preparing, Ready or Completed. Cancelling is `cancelOrder`'s job. */
export async function advanceOrder(id: string, to: OrderStage): Promise<OrderChange> {
  if (!UUID.test(id)) return { error: MISSING };
  return db.transaction(async (tx) => {
    const order = await lock(tx, id);
    if (!order) return { error: MISSING };
    // A second press of the same button.
    if (order.stage === to) return {};
    if (to === "cancelled" || !canMove(order.stage, to)) return { error: notFrom(order.stage) };
    if (order.refundRequestedAt) return { error: REFUND_UNDER_WAY };
    await tx.update(orders).set({ stage: to }).where(eq(orders.id, id));
    return {};
  });
}

/**
 * Refunds the test payment and marks the Order Cancelled. A sample Order has no payment.
 *
 * Money and database cannot change in one transaction, so it goes in two. First `refundRequestedAt`
 * is saved: from then on the Order can only be Cancelled, whatever happens to us. Then, with the row
 * locked so that a second cancel waits and finds it done, Stripe is asked (it finds a refund it
 * already made rather than making another) and the stage is saved. Only a refund that has succeeded
 * makes the Order Cancelled: one still pending leaves it as it is, locked to Cancel; one that failed
 * or was refused unlocks it. The lock is held while Stripe
 * answers, which the client bounds; only Admins can get here.
 *
 * The refund is asked for only here, and `gateway` is null when there are no Stripe keys.
 */
export async function cancelOrder(id: string, gateway: PaymentGateway | null): Promise<OrderChange> {
  if (!UUID.test(id)) return { error: MISSING };

  const started = await db.transaction(async (tx): Promise<OrderChange | { resume: boolean }> => {
    const order = await lock(tx, id);
    if (!order) return { error: MISSING };
    if (order.stage === "cancelled") return {};
    if (!canCancel(order.stage)) return { error: notFrom(order.stage) };
    if (order.isSample) {
      await tx.update(orders).set({ stage: "cancelled" }).where(eq(orders.id, id));
      return {};
    }
    if (!gateway) return { error: NOT_REFUNDED };
    if (!order.refundRequestedAt) await tx.update(orders).set({ refundRequestedAt: new Date() }).where(eq(orders.id, id));
    return { resume: order.refundRequestedAt !== null };
  });
  if (!("resume" in started)) return started;

  return db.transaction(async (tx) => {
    const order = await lock(tx, id);
    if (!order) return { error: MISSING };
    if (order.stage === "cancelled") return {};
    // Another press was refused while this one waited. Never ask Stripe without the saved marker.
    if (!order.refundRequestedAt) return { error: NOT_REFUNDED };

    let outcome;
    try {
      outcome = await gateway!.refundPayment({
        paymentIntentId: order.paymentIntentId!,
        amountCents: order.totalCents,
        resume: started.resume,
      });
    } catch (error) {
      console.error(`Refunding Order ${order.number} has an unknown outcome:`, error instanceof Error ? error.message : error);
      return { error: UNKNOWN_REFUND };
    }
    if (outcome === "pending") return { error: PENDING_REFUND };
    if (outcome === "refused" || outcome === "failed") {
      await tx.update(orders).set({ refundRequestedAt: null }).where(eq(orders.id, id));
      return { error: outcome === "failed" ? FAILED_REFUND : NOT_REFUNDED };
    }
    await tx.update(orders).set({ stage: "cancelled" }).where(eq(orders.id, id));
    return {};
  });
}
