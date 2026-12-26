import { eq, sql } from "drizzle-orm";
import Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadCatalogue } from "../catalogue-read";
import type { CheckoutDetails, CheckoutLine, CheckoutRequest } from "../checkout";
import { db } from "../db/client";
import { checkouts, orders, products, sizes } from "../db/schema";
import type { Payment, PaymentGateway } from "../payments/gateway";
import { handleStripeWebhook } from "../payments/webhook";
import { confirmCheckout, confirmPayment, getOrderByToken, startCheckout } from "./checkout";

const { hostname } = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(hostname)) throw new Error("These tests only run against the local database.");

/** Saturday 26 December 2026, in the shop. */
const now = () => new Date("2026-12-26T04:00:00Z");

/** Stands in for Stripe. `pay` is what the Customer's browser would do with Stripe directly. */
function fakeGateway() {
  const payments = new Map<string, Payment>();
  const gateway: PaymentGateway = {
    async createPayment({ amountCents, currency, checkoutId }) {
      const id = `pi_${checkoutId}`;
      const payment = payments.get(id) ?? {
        id,
        status: "requires_payment_method",
        amountCents,
        amountReceivedCents: 0,
        currency,
        livemode: false,
        clientSecret: `${id}_secret`,
      };
      payments.set(id, payment);
      return { ...payment };
    },
    async retrievePayment(id) {
      const payment = payments.get(id);
      if (!payment) throw new Error(`No payment ${id}`);
      return { ...payment };
    },
    async refundPayment() {
      throw new Error("Checkout refunds nothing.");
    },
  };
  function pay(checkoutId: string, changes: Partial<Payment> = {}) {
    const payment = payments.get(`pi_${checkoutId}`)!;
    Object.assign(payment, { status: "succeeded", amountReceivedCents: payment.amountCents }, changes);
  }
  return { gateway, payments, pay };
}

const details: CheckoutDetails = {
  name: "Sample Customer",
  email: "sample@example.com",
  phone: "0900 000 0000",
  fulfilment: "collection",
  address: "",
  date: "2026-12-29",
  window: 10,
};

let strawberry: CheckoutLine;

/** Two 8″ Strawberry Charlottes, as the starting data sells them: $64 each. */
async function strawberryLine(): Promise<CheckoutLine> {
  const product = (await loadCatalogue()).products.find((p) => p.slug === "strawberry-charlotte")!;
  const size = product.sizes.find((s) => s.label === "8″")!;
  return {
    slug: product.slug,
    name: product.name,
    sizeId: size.id,
    options: Object.fromEntries(product.choiceGroups.map((g) => [g.id, g.options.find((o) => o.isDefault)!.id])),
    message: "Happy birthday, Mia",
    qty: 2,
    seenUnitPriceCents: size.priceCents,
  };
}

const request = (changes: Partial<CheckoutRequest> = {}): CheckoutRequest => ({
  details,
  lines: [strawberry],
  previousCheckoutId: null,
  ...changes,
});

async function started(fake: ReturnType<typeof fakeGateway>, changes: Partial<CheckoutRequest> = {}) {
  const result = await startCheckout(request(changes), { gateway: fake.gateway, now: now() });
  if (result.status !== "pay") throw new Error(`Expected to pay, got ${JSON.stringify(result)}`);
  return result;
}

const orderCount = async () => (await db.select().from(orders)).length;

async function clear() {
  await db.delete(orders);
  await db.delete(checkouts);
}

beforeAll(async () => {
  strawberry = await strawberryLine();
});
beforeEach(clear);
afterAll(async () => {
  await clear();
});

describe("starting a checkout", () => {
  it("asks Stripe for the total worked out from current prices, and makes no Order", async () => {
    const fake = fakeGateway();
    const result = await started(fake, { details: { ...details, fulfilment: "delivery", address: "1 Example Street" } });

    expect(result.totalCents).toBe(13600); // 2 × $64 + $8
    expect([...fake.payments.values()]).toMatchObject([{ amountCents: 13600, currency: "usd" }]);
    expect(await orderCount()).toBe(0);
  });

  it("stops before payment when a price changed or a Product sold out, and shows what", async () => {
    const fake = fakeGateway();
    const size = eq(sizes.id, strawberry.sizeId);
    const product = eq(products.slug, strawberry.slug);
    try {
      await db.update(sizes).set({ priceCents: 7000 }).where(size);
      expect(await startCheckout(request(), { gateway: fake.gateway, now: now() })).toMatchObject({
        status: "changed",
        changes: ["Strawberry Charlotte (8″) is now $70, not $64."],
      });

      await db.update(sizes).set({ priceCents: 6400 }).where(size);
      await db.update(products).set({ status: "sold-out" }).where(product);
      expect(await startCheckout(request(), { gateway: fake.gateway, now: now() })).toMatchObject({
        status: "changed",
        changes: ["Strawberry Charlotte is no longer available."],
      });
      expect(fake.payments.size).toBe(0);
    } finally {
      await db.update(sizes).set({ priceCents: 6400 }).where(size);
      await db.update(products).set({ status: "available" }).where(product);
    }
  });

  it("checks the date rules again on the server", async () => {
    const fake = fakeGateway();
    const result = await startCheckout(request({ details: { ...details, date: "2026-12-28" } }), {
      gateway: fake.gateway,
      now: now(),
    });
    expect(result).toMatchObject({ status: "invalid", errors: { date: expect.stringContaining("Monday") } });
    expect(fake.payments.size).toBe(0);
  });

  it("uses the same payment again after a decline, and a new one when anything changed", async () => {
    const fake = fakeGateway();
    const first = await started(fake);
    const retry = await started(fake, { previousCheckoutId: first.checkoutId });
    expect(retry).toEqual(first);

    const edited = await started(fake, {
      previousCheckoutId: first.checkoutId,
      lines: [{ ...strawberry, qty: 1 }],
    });
    expect(edited.checkoutId).not.toBe(first.checkoutId);
    expect(edited.totalCents).toBe(6400);
  });

  it("never takes a second payment once the previous one succeeded", async () => {
    const fake = fakeGateway();
    const first = await started(fake);
    fake.pay(first.checkoutId);

    const again = await startCheckout(request({ previousCheckoutId: first.checkoutId }), {
      gateway: fake.gateway,
      now: now(),
    });
    expect(again.status).toBe("paid");
    expect(fake.payments.size).toBe(1);
    expect(await orderCount()).toBe(1);
  });
});

describe("confirming a payment", () => {
  it("makes exactly one Order however many times, and however concurrently, it is confirmed", async () => {
    const fake = fakeGateway();
    const { checkoutId } = await started(fake);
    fake.pay(checkoutId);

    const results = await Promise.all([
      ...Array.from({ length: 8 }, () => confirmCheckout(checkoutId, fake.gateway)),
      confirmPayment(`pi_${checkoutId}`, fake.gateway), // the webhook
    ]);
    results.push(await confirmCheckout(checkoutId, fake.gateway));

    expect(new Set(results.map((r) => (r.status === "paid" ? r.token : r.status))).size).toBe(1);
    expect(results[0].status).toBe("paid");
    expect(await orderCount()).toBe(1);
  });

  it("makes no Order until Stripe says the payment succeeded", async () => {
    const fake = fakeGateway();
    const { checkoutId } = await started(fake);
    expect(await confirmCheckout(checkoutId, fake.gateway)).toEqual({ status: "unpaid" });
    expect(await orderCount()).toBe(0);
  });

  it.each([
    ["a different amount", { amountReceivedCents: 1 }],
    ["another currency", { currency: "php" }],
    ["a live-mode payment", { livemode: true }],
  ])("refuses %s", async (_name, changes) => {
    const fake = fakeGateway();
    const { checkoutId } = await started(fake);
    fake.pay(checkoutId, changes);
    expect(await confirmCheckout(checkoutId, fake.gateway)).toEqual({ status: "refused" });
    expect(await orderCount()).toBe(0);
  });

  it("knows nothing of a checkout that never was", async () => {
    const fake = fakeGateway();
    expect(await confirmCheckout("00000000-0000-4000-8000-000000000000", fake.gateway)).toEqual({ status: "unknown" });
    expect(await confirmPayment("pi_nope", fake.gateway)).toEqual({ status: "unknown" });
  });
});

describe("an Order", () => {
  async function placed() {
    const fake = fakeGateway();
    const { checkoutId } = await started(fake);
    fake.pay(checkoutId);
    const result = await confirmCheckout(checkoutId, fake.gateway);
    if (result.status !== "paid") throw new Error(result.status);
    return result.token;
  }

  it("is read by its token, is New, and keeps its prices and names when the Product changes", async () => {
    const token = await placed();
    try {
      await db.update(sizes).set({ priceCents: 9900 }).where(eq(sizes.id, strawberry.sizeId));
      await db.update(products).set({ name: "Renamed" }).where(eq(products.slug, strawberry.slug));

      expect(await getOrderByToken(token)).toMatchObject({
        stage: "new",
        isSample: false,
        date: "2026-12-29",
        windowStart: 10,
        totalCents: 12800,
        lines: [{ productName: "Strawberry Charlotte", sizeLabel: "8″", unitPriceCents: 6400, qty: 2 }],
      });
    } finally {
      await db.update(sizes).set({ priceCents: 6400 }).where(eq(sizes.id, strawberry.sizeId));
      await db.update(products).set({ name: "Strawberry Charlotte" }).where(eq(products.slug, strawberry.slug));
    }
  });

  it("cannot be read by its number or by anything that is not its token", async () => {
    await placed();
    const [{ number, id }] = await db.select().from(orders);
    for (const guess of [String(number), id, "", "x".repeat(43)]) {
      expect(await getOrderByToken(guess)).toBeNull();
    }
  });

  it("cannot be read through the public database roles", async () => {
    await placed();
    for (const role of ["anon", "authenticated"]) {
      for (const table of ["orders", "order_lines", "checkouts"]) {
        const rows = await db.transaction(async (tx) => {
          await tx.execute(sql.raw(`set local role ${role}`));
          return tx.execute(sql.raw(`select * from public.${table}`));
        });
        expect(rows).toHaveLength(0);
      }
    }
  });

  it("is deleted after 30 days by the daily job, unless it is a sample", async () => {
    await placed();
    const old = sql`now() - interval '31 days'`;
    await db.insert(orders).values(
      ["visitor", "sample", "recent"].map((token) => ({
        token,
        isSample: token === "sample",
        paymentIntentId: token === "sample" ? null : `pi_${token}`,
        customerName: token,
        email: "a@example.com",
        phone: "000000",
        fulfilment: "collection" as const,
        date: "2026-12-29",
        windowStart: 10,
        subtotalCents: 1,
        deliveryFeeCents: 0,
        totalCents: 1,
        createdAt: token === "recent" ? sql`now() - interval '29 days'` : old,
      })),
    );

    await db.execute(sql`select public.delete_old_orders()`);

    const left = (await db.select().from(orders)).map((o) => o.customerName).sort();
    expect(left).toEqual(["Sample Customer", "recent", "sample"]);
    const jobs = await db.execute(sql`select command from cron.job where jobname = 'delete-old-orders'`);
    expect(jobs).toHaveLength(1);
  });
});

describe("Stripe's webhook", () => {
  const secret = "whsec_test_only";

  function event(paymentIntentId: string, signedWith = secret) {
    const payload = JSON.stringify({
      id: "evt_1",
      object: "event",
      livemode: false,
      type: "payment_intent.succeeded",
      data: { object: { id: paymentIntentId, object: "payment_intent" } },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: signedWith });
    return new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": signature },
      body: payload,
    });
  }

  it("makes the Order, once, when the browser never came back", async () => {
    const fake = fakeGateway();
    const { checkoutId } = await started(fake);
    fake.pay(checkoutId);
    for (let delivery = 0; delivery < 2; delivery++) {
      const response = await handleStripeWebhook(event(`pi_${checkoutId}`), { gateway: fake.gateway, secret });
      expect(response.status).toBe(200);
    }
    expect(await orderCount()).toBe(1);
  });

  it("refuses a bad signature, and is off without a secret", async () => {
    const fake = fakeGateway();
    const { checkoutId } = await started(fake);
    fake.pay(checkoutId);
    const forged = event(`pi_${checkoutId}`, "whsec_someone_else");
    expect((await handleStripeWebhook(forged, { gateway: fake.gateway, secret })).status).toBe(400);
    const off = event(`pi_${checkoutId}`);
    expect((await handleStripeWebhook(off, { gateway: fake.gateway, secret: undefined })).status).toBe(404);
    expect(await orderCount()).toBe(0);
  });
});
