import { readFileSync, readdirSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/client";
import { orderLines, orders, products, sizes } from "../db/schema";
import type { PaymentGateway, RefundOutcome } from "../payments/gateway";
import { shopToday } from "../schedule";
import { advanceOrder, cancelOrder, getOrder, getOverview, listOrders } from "./admin";

const { hostname } = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(hostname)) throw new Error("These tests only run against the local database.");

/**
 * Stands in for Stripe's refunds. `refunded` is the money actually given back, once per payment,
 * as Stripe keeps it; `answer` is what the next call says or does.
 */
function fakeGateway(answer: () => Promise<RefundOutcome | "lost"> = async () => "refunded") {
  const refunded: { paymentIntentId: string; amountCents: number }[] = [];
  let calls = 0;
  const gateway: PaymentGateway = {
    async createPayment() {
      throw new Error("Cancelling creates no payment.");
    },
    async retrievePayment() {
      throw new Error("Cancelling reads no payment.");
    },
    async refundPayment(input) {
      calls++;
      const outcome = await answer();
      if (outcome !== "refused" && outcome !== "failed" && !refunded.some((r) => r.paymentIntentId === input.paymentIntentId)) refunded.push({ paymentIntentId: input.paymentIntentId, amountCents: input.amountCents });
      if (outcome === "lost") throw new Error("Connection lost");
      return outcome;
    },
  };
  return { gateway, refunded, calls: () => calls };
}

let made = 0;
async function place(changes: Partial<typeof orders.$inferInsert> = {}) {
  made++;
  const [order] = await db
    .insert(orders)
    .values({
      token: `admin-test-${made}-${Date.now()}`,
      paymentIntentId: changes.isSample ? null : `pi_admin_${made}_${Date.now()}`,
      customerName: `Customer ${made}`,
      email: "a@example.com",
      phone: "000000",
      fulfilment: "collection",
      date: "2026-12-29",
      windowStart: 10,
      subtotalCents: 5200,
      deliveryFeeCents: 0,
      totalCents: 5200,
      ...changes,
    })
    .returning();
  await db.insert(orderLines).values({
    orderId: order.id,
    position: 0,
    productSlug: "midnight-chocolate",
    productName: "Midnight Chocolate",
    sizeLabel: "6″",
    sizeDetail: "Serves 6–8",
    options: [{ group: "Sponge", option: "Dark chocolate" }],
    message: "",
    qty: 1,
    unitPriceCents: 5200,
  });
  return order;
}

const saved = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];

/** Put the made-up Orders back as the migration leaves them. */
async function sampleOrders() {
  const file = readdirSync("supabase/migrations").find((name) => name.endsWith("_sample_orders.sql"))!;
  await db.execute(sql.raw(readFileSync(`supabase/migrations/${file}`, "utf8")));
}

beforeEach(async () => {
  await db.delete(orders);
});
afterAll(async () => {
  await db.delete(orders);
  await sampleOrders();
});

describe("moving an Order along", () => {
  it("goes New, Preparing, Ready, Completed, checking the stage that is saved", async () => {
    const { id } = await place();
    expect(await advanceOrder(id, "ready")).toEqual({ error: expect.stringContaining("New") });
    for (const to of ["preparing", "ready", "completed"] as const) {
      expect(await advanceOrder(id, to)).toEqual({});
      expect((await saved(id)).stage).toBe(to);
    }
    expect(await advanceOrder(id, "preparing")).toEqual({ error: expect.stringContaining("Completed") });
    expect((await saved(id)).stage).toBe("completed");
  });

  it("answers a repeated press with success and changes nothing", async () => {
    const { id } = await place({ stage: "ready" });
    expect(await advanceOrder(id, "ready")).toEqual({});
  });

  it("never cancels without a refund", async () => {
    const { id } = await place();
    expect(await advanceOrder(id, "cancelled")).toEqual({ error: expect.any(String) });
    expect((await saved(id)).stage).toBe("new");
  });

  it("knows nothing of an Order that is not there", async () => {
    for (const id of ["00000000-0000-4000-8000-00000000dead", "nonsense"]) {
      expect(await advanceOrder(id, "preparing")).toEqual({ error: expect.any(String) });
      expect(await cancelOrder(id, fakeGateway().gateway)).toEqual({ error: expect.any(String) });
    }
  });
});

describe("cancelling an Order", () => {
  it("refunds the whole payment, then marks it Cancelled", async () => {
    const order = await place({ stage: "preparing" });
    const fake = fakeGateway();
    expect(await cancelOrder(order.id, fake.gateway)).toEqual({});
    expect(fake.refunded).toEqual([{ paymentIntentId: order.paymentIntentId, amountCents: 5200 }]);
    expect((await saved(order.id)).stage).toBe("cancelled");
  });

  it("refunds once however many times, and however concurrently, it is asked", async () => {
    const { id } = await place();
    const fake = fakeGateway(() => new Promise((resolve) => setTimeout(() => resolve("refunded"), 50)));
    const results = await Promise.all(Array.from({ length: 4 }, () => cancelOrder(id, fake.gateway)));
    results.push(await cancelOrder(id, fake.gateway));
    expect(results).toEqual([{}, {}, {}, {}, {}]);
    expect(fake.calls()).toBe(1);
    expect(fake.refunded).toHaveLength(1);
  });

  it("leaves the Order as it was when the refund is refused, and lets it carry on", async () => {
    const { id } = await place();
    expect(await cancelOrder(id, fakeGateway(async () => "refused").gateway)).toEqual({
      error: expect.stringContaining("not Cancelled"),
    });
    expect(await saved(id)).toMatchObject({ stage: "new", refundRequestedAt: null });
    expect(await advanceOrder(id, "preparing")).toEqual({});
  });

  it("keeps its stage while the refund is pending, and is Cancelled once it has succeeded", async () => {
    const { id } = await place({ stage: "preparing" });
    let status: RefundOutcome = "pending";
    const fake = fakeGateway(async () => status);
    expect(await cancelOrder(id, fake.gateway)).toEqual({ error: expect.stringContaining("still being processed") });
    expect(await saved(id)).toMatchObject({ stage: "preparing", refundRequestedAt: expect.any(Date) });
    expect(await advanceOrder(id, "ready")).toEqual({ error: expect.stringContaining("refund") });

    status = "refunded";
    expect(await cancelOrder(id, fake.gateway)).toEqual({});
    expect((await saved(id)).stage).toBe("cancelled");
    expect(fake.refunded).toHaveLength(1);
  });

  it("says the refund failed, and can be tried again", async () => {
    const { id } = await place();
    expect(await cancelOrder(id, fakeGateway(async () => "failed").gateway)).toEqual({
      error: expect.stringContaining("The refund failed"),
    });
    expect(await saved(id)).toMatchObject({ stage: "new", refundRequestedAt: null });
    expect(await cancelOrder(id, fakeGateway().gateway)).toEqual({});
    expect((await saved(id)).stage).toBe("cancelled");
  });

  it("tells Stripe's side whether it is finishing an earlier try", async () => {
    const { id } = await place();
    const resumed: (boolean | undefined)[] = [];
    let status: RefundOutcome = "pending";
    const { gateway } = fakeGateway(async () => status);
    const watched: PaymentGateway = {
      ...gateway,
      refundPayment: (input) => (resumed.push(input.resume), gateway.refundPayment(input)),
    };
    await cancelOrder(id, watched);
    status = "refunded";
    await cancelOrder(id, watched);
    expect(resumed).toEqual([false, true]);
  });

  it("is not Cancelled without Stripe keys", async () => {
    const { id } = await place();
    expect(await cancelOrder(id, null)).toEqual({ error: expect.stringContaining("not Cancelled") });
    expect(await saved(id)).toMatchObject({ stage: "new", refundRequestedAt: null });
  });

  it("recovers when the refund went through but its answer was lost, without refunding twice", async () => {
    const { id } = await place();
    let lost = true;
    const fake = fakeGateway(async () => (lost ? "lost" : "refunded"));
    expect(await cancelOrder(id, fake.gateway)).toEqual({ error: expect.stringContaining("not Cancelled") });
    expect((await saved(id)).stage).toBe("new");

    // The money may be back, so the Order can go nowhere but Cancelled.
    expect(await advanceOrder(id, "preparing")).toEqual({ error: expect.stringContaining("refund") });
    lost = false;
    expect(await cancelOrder(id, fake.gateway)).toEqual({});
    expect((await saved(id)).stage).toBe("cancelled");
    expect(fake.refunded).toHaveLength(1);
  });

  it("recovers when the refund went through but the database write was lost", async () => {
    const { id } = await place();
    const fake = fakeGateway();
    // The database refuses to save the new stage, after Stripe has already refunded.
    await db.execute(sql`alter table orders add constraint test_no_cancel check (stage <> 'cancelled')`);
    try {
      await expect(cancelOrder(id, fake.gateway)).rejects.toThrow();
    } finally {
      await db.execute(sql`alter table orders drop constraint test_no_cancel`);
    }
    expect(await saved(id)).toMatchObject({ stage: "new", refundRequestedAt: expect.any(Date) });
    expect(await advanceOrder(id, "preparing")).toEqual({ error: expect.stringContaining("refund") });

    expect(await cancelOrder(id, fake.gateway)).toEqual({});
    expect((await saved(id)).stage).toBe("cancelled");
    expect(fake.refunded).toHaveLength(1);
  });

  it("refunds nothing once Completed", async () => {
    const { id } = await place({ stage: "completed" });
    const fake = fakeGateway();
    expect(await cancelOrder(id, fake.gateway)).toEqual({ error: expect.stringContaining("Completed") });
    expect(fake.calls()).toBe(0);
  });

  it("never calls Stripe for a sample Order", async () => {
    const { id } = await place({ isSample: true });
    const fake = fakeGateway();
    expect(await cancelOrder(id, fake.gateway)).toEqual({});
    expect(fake.calls()).toBe(0);
    expect((await saved(id)).stage).toBe("cancelled");
  });
});

describe("reading Orders", () => {
  it("lists them newest first, all or one stage's", async () => {
    await place({ customerName: "Older", createdAt: new Date("2026-12-20T00:00:00Z") });
    await place({ customerName: "Newer", stage: "ready", createdAt: new Date("2026-12-21T00:00:00Z") });
    expect((await listOrders(null)).map((o) => o.customerName)).toEqual(["Newer", "Older"]);
    expect((await listOrders("ready")).map((o) => o.customerName)).toEqual(["Newer"]);
  });

  it("finds them by number or Customer name, within a stage", async () => {
    const { number } = await place({ customerName: "Avery Sample" });
    await place({ customerName: "Robin Placeholder", stage: "ready" });
    await place({ customerName: "Sam_100% Sample", stage: "ready" });
    const found = async (search: string, stage: "ready" | null = null) =>
      (await listOrders(stage, { search })).map((o) => o.customerName).sort();

    expect(await found(String(number))).toEqual(["Avery Sample"]);
    expect(await found(` #${number} `)).toEqual(["Avery Sample"]);
    expect(await found(`Order ${number}`)).toEqual(["Avery Sample"]);
    expect(await found("sample")).toEqual(["Avery Sample", "Sam_100% Sample"]);
    expect(await found("sample", "ready")).toEqual(["Sam_100% Sample"]);
    expect(await found(String(number), "ready")).toEqual([]);
    // Typed characters are themselves, not wildcards.
    expect(await found("%")).toEqual(["Sam_100% Sample"]);
    expect(await found("_")).toEqual(["Sam_100% Sample"]);
    expect(await found("99999999999")).toEqual([]);
    expect(await found("  ")).toHaveLength(3);
  });

  it("gives one Order with its lines by its number", async () => {
    const { number } = await place();
    expect(await getOrder(number)).toMatchObject({ number, lines: [{ productName: "Midnight Chocolate" }] });
    expect(await getOrder(1)).toBeNull();
    expect(await getOrder(Number.NaN)).toBeNull();
    expect(await getOrder(1e12)).toBeNull();
  });

  it("totals sales without the Cancelled Orders", async () => {
    const now = new Date("2026-12-26T04:00:00Z");
    await place({ createdAt: new Date("2026-12-25T00:00:00Z") });
    await place({ createdAt: new Date("2026-12-10T00:00:00Z") });
    await place({ stage: "cancelled", createdAt: new Date("2026-12-25T00:00:00Z") });
    const { sales, recent } = await getOverview(now);
    expect(sales).toEqual({ allCents: 10400, allCount: 2, weekCents: 5200, weekCount: 1 });
    expect(recent).toHaveLength(3);
  });

  it("names the Products that are Sold out or have a Sample price", async () => {
    const midnight = eq(products.slug, "midnight-chocolate");
    const [{ id }] = await db.select({ id: products.id }).from(products).where(midnight);
    const before = await db.select().from(sizes).where(eq(sizes.productId, id));
    try {
      await db.update(products).set({ status: "sold-out" }).where(midnight);
      await db.update(sizes).set({ isSamplePrice: false }).where(eq(sizes.productId, id));
      const { soldOut, samplePrice } = await getOverview();
      expect(soldOut.map((p) => p.name)).toEqual(["Midnight Chocolate"]);
      expect(samplePrice.map((p) => p.name)).toEqual([
        "Strawberry Charlotte",
        "Lemon Lavender",
        "Rose Pistachio Petits",
      ]);
    } finally {
      await db.update(products).set({ status: "available" }).where(midnight);
      for (const size of before) await db.update(sizes).set(size).where(eq(sizes.id, size.id));
    }
  });
});

describe("the sample Orders", () => {
  it("are one for each stage, made up, dated to suit their stage, and added only once", async () => {
    await sampleOrders();
    await sampleOrders();
    const rows = await listOrders(null);
    expect(rows.map((o) => o.stage).sort()).toEqual(["cancelled", "completed", "new", "preparing", "ready"]);
    const today = shopToday();
    for (const row of rows) {
      expect(row.isSample).toBe(true);
      expect(new Date(`${row.date}T00:00:00Z`).getUTCDay()).not.toBe(1);
      expect(row.date < today).toBe(row.stage === "completed");
      const full = (await getOrder(row.number))!;
      expect(full.email).toMatch(/@example\.com$/);
      expect(full.phone).toMatch(/^0000 /);
      expect(full.paymentIntentId).toBeNull();
      expect(full.totalCents).toBe(
        full.lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0) + full.deliveryFeeCents,
      );
    }
  });

  it("move to the past once completed, when the daily job runs", async () => {
    await sampleOrders();
    const [first] = await listOrders("new");
    await db.update(orders).set({ stage: "completed" }).where(eq(orders.id, first.id));
    await db.execute(sql`select public.refresh_sample_order_dates()`);
    const moved = (await getOrder(first.number))!;
    expect(moved.date < shopToday()).toBe(true);
    expect(moved.createdAt < new Date(`${moved.date}T00:00:00+08:00`)).toBe(true);
    const jobs = await db.execute(sql`select command from cron.job where jobname = 'refresh-sample-orders'`);
    expect(jobs).toHaveLength(1);
  });
});
