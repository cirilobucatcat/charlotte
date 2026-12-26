import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { refundThroughStripe, type RefundsApi } from "./refund";

const input = { paymentIntentId: "pi_1", amountCents: 5200 };

const rejected = (code: string) =>
  new Stripe.errors.StripeInvalidRequestError({ type: "invalid_request_error", code, message: code });

/** Stands in for Stripe's refunds: what it holds, and what creating one does. */
function refunds(held: { status: string; amount: number }[] = [], onCreate: () => string = () => "succeeded") {
  const created: unknown[] = [];
  const api: RefundsApi = {
    async list() {
      return { data: held.map((r) => ({ ...r })) };
    },
    async create(params) {
      created.push(params);
      const status = onCreate();
      held.push({ status, amount: input.amountCents });
      return { status, amount: input.amountCents };
    },
  };
  return { api, created, held };
}

describe("refunding a payment through Stripe", () => {
  it("refunds the whole payment", async () => {
    const fake = refunds();
    expect(await refundThroughStripe(fake.api, input)).toBe("refunded");
    expect(fake.created).toEqual([{ payment_intent: "pi_1" }]);
  });

  it("does not refund again when Stripe already has a succeeded refund", async () => {
    const fake = refunds([{ status: "succeeded", amount: 5200 }]);
    expect(await refundThroughStripe(fake.api, input)).toBe("refunded");
    expect(fake.created).toEqual([]);
  });

  it.each(["pending", "requires_action"])("is not refunded while the refund is %s, and asks for no second one", async (status) => {
    const fake = refunds([], () => status);
    expect(await refundThroughStripe(fake.api, input)).toBe("pending");
    expect(await refundThroughStripe(fake.api, { ...input, resume: true })).toBe("pending");
    expect(fake.created).toHaveLength(1);
  });

  it.each(["failed", "canceled"])("says the refund being waited for %s, and only the next try asks again", async (status) => {
    const fake = refunds([{ status, amount: 5200 }]);
    expect(await refundThroughStripe(fake.api, { ...input, resume: true })).toBe("failed");
    expect(fake.created).toEqual([]);
    expect(await refundThroughStripe(fake.api, input)).toBe("refunded");
    expect(fake.created).toHaveLength(1);
  });

  it("asks again when a resumed attempt finds no refund at all", async () => {
    const fake = refunds();
    expect(await refundThroughStripe(fake.api, { ...input, resume: true })).toBe("refunded");
    expect(fake.created).toHaveLength(1);
  });

  it("says failed when the new refund itself fails", async () => {
    expect(await refundThroughStripe(refunds([], () => "failed").api, input)).toBe("failed");
  });

  it("says refused when Stripe rejects the refund and holds none", async () => {
    const fake = refunds([], () => {
      throw rejected("charge_disputed");
    });
    expect(await refundThroughStripe(fake.api, input)).toBe("refused");
  });

  it("says refunded when another request refunded it first", async () => {
    const held: { status: string; amount: number }[] = [];
    const fake = refunds(held, () => {
      held.push({ status: "succeeded", amount: 5200 });
      throw rejected("charge_already_refunded");
    });
    expect(await refundThroughStripe(fake.api, input)).toBe("refunded");
  });

  it("says refused for a payment this Stripe account does not have", async () => {
    const api: RefundsApi = {
      list: async () => {
        throw rejected("resource_missing");
      },
      create: async () => {
        throw new Error("not reached");
      },
    };
    expect(await refundThroughStripe(api, input)).toBe("refused");
  });

  it("does not guess when the answer is lost", async () => {
    const fake = refunds([], () => {
      throw new Stripe.errors.StripeConnectionError({ type: "api_error", message: "timed out" });
    });
    await expect(refundThroughStripe(fake.api, input)).rejects.toThrow("timed out");
  });
});
