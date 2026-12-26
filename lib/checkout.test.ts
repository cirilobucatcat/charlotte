import { describe, expect, it } from "vitest";
import type { BagCatalogue } from "./bag";
import {
  detailsErrors,
  parseCheckoutRequest,
  priceCheckout,
  SAMPLE_DETAILS,
  type CheckoutDetails,
  type CheckoutLine,
} from "./checkout";

const TODAY = "2026-12-26";

const catalogue: BagCatalogue = [
  {
    slug: "strawberry-charlotte",
    name: "Strawberry Charlotte",
    soldOut: false,
    allowsMessage: true,
    sizes: [{ id: "s-8", label: "8″", detail: "Serves 10–12", priceCents: 6400 }],
    choiceGroups: [{ id: "g-sponge", name: "Sponge", options: [{ id: "o-dark", name: "Dark chocolate" }] }],
  },
  {
    slug: "rose-pistachio-petits",
    name: "Rose Pistachio Petits",
    soldOut: false,
    allowsMessage: false,
    sizes: [{ id: "s-box", label: "Box of six", detail: "Six petits gâteaux", priceCents: 2850 }],
    choiceGroups: [],
  },
];

const cake: CheckoutLine = {
  slug: "strawberry-charlotte",
  name: "Strawberry Charlotte",
  sizeId: "s-8",
  options: { "g-sponge": "o-dark" },
  message: "Happy birthday, Mia",
  qty: 2,
  seenUnitPriceCents: 6400,
};

const box: CheckoutLine = {
  slug: "rose-pistachio-petits",
  name: "Rose Pistachio Petits",
  sizeId: "s-box",
  options: {},
  message: "",
  qty: 1,
  seenUnitPriceCents: 2850,
};

const details: CheckoutDetails = {
  name: "Sample Customer",
  email: "sample@example.com",
  phone: "0900 000 0000",
  fulfilment: "collection",
  address: "",
  date: "2026-12-29",
  window: 10,
};

describe("priceCheckout", () => {
  it("totals current prices and keeps the names as they are now", () => {
    expect(priceCheckout([cake, box], catalogue, "collection")).toEqual({
      ok: true,
      subtotalCents: 15650,
      feeCents: 0,
      totalCents: 15650,
      lines: [
        {
          slug: "strawberry-charlotte",
          productName: "Strawberry Charlotte",
          sizeLabel: "8″",
          sizeDetail: "Serves 10–12",
          options: [{ group: "Sponge", option: "Dark chocolate" }],
          message: "Happy birthday, Mia",
          qty: 2,
          unitPriceCents: 6400,
        },
        {
          slug: "rose-pistachio-petits",
          productName: "Rose Pistachio Petits",
          sizeLabel: "Box of six",
          sizeDetail: "Six petits gâteaux",
          options: [],
          message: "",
          qty: 1,
          unitPriceCents: 2850,
        },
      ],
    });
  });

  it("adds the $8 delivery fee for Delivery", () => {
    expect(priceCheckout([box], catalogue, "delivery")).toMatchObject({ feeCents: 800, totalCents: 3650 });
  });

  it("stops when a price is not the one the Customer saw, whichever way it moved", () => {
    expect(priceCheckout([{ ...cake, seenUnitPriceCents: 6000 }, box], catalogue, "collection")).toEqual({
      ok: false,
      changes: ["Strawberry Charlotte (8″) is now $64, not $60."],
    });
    expect(priceCheckout([{ ...box, seenUnitPriceCents: 1 }], catalogue, "collection")).toMatchObject({ ok: false });
  });

  it("stops for a Message on a Product that no longer takes one, rather than charging for it or dropping it", () => {
    const plain = catalogue.map((p) => ({ ...p, allowsMessage: false }));
    expect(priceCheckout([cake], plain, "collection")).toEqual({
      ok: false,
      changes: [
        "Strawberry Charlotte no longer takes a Message. Remove it from your bag and add it again without one.",
      ],
    });
    expect(priceCheckout([{ ...cake, message: "  " }], plain, "collection")).toMatchObject({ ok: true });
  });

  it("stops when a Product is sold out or gone", () => {
    const soldOut = catalogue.map((p) => ({ ...p, soldOut: p.slug === cake.slug }));
    expect(priceCheckout([cake], soldOut, "collection")).toEqual({
      ok: false,
      changes: ["Strawberry Charlotte is no longer available."],
    });
    expect(priceCheckout([cake], [], "collection")).toMatchObject({ ok: false });
  });
});

describe("detailsErrors", () => {
  it("accepts complete details, and the sample ones once a date and Time window are chosen", () => {
    expect(detailsErrors(details, TODAY)).toEqual({});
    expect(detailsErrors({ ...SAMPLE_DETAILS, fulfilment: "delivery", date: "2026-12-29", window: 16 }, TODAY)).toEqual({});
  });

  it("asks for what is missing", () => {
    const empty = { ...details, name: " ", email: "nope", phone: "", date: "", window: null };
    expect(Object.keys(detailsErrors(empty, TODAY)).sort()).toEqual(["date", "email", "name", "phone", "window"]);
  });

  it("needs an address for Delivery only", () => {
    expect(detailsErrors(details, TODAY).address).toBeUndefined();
    expect(detailsErrors({ ...details, fulfilment: "delivery" }, TODAY).address).toBe("Enter the delivery address.");
  });

  it("applies the date rules", () => {
    expect(detailsErrors({ ...details, date: "2026-12-28" }, TODAY).date).toMatch(/Monday/);
    expect(detailsErrors({ ...details, date: "2026-12-27" }, TODAY).date).toMatch(/2 days/);
  });
});

describe("parseCheckoutRequest", () => {
  const request = { details, lines: [cake], previousCheckoutId: null };

  it("accepts what the checkout page sends", () => {
    expect(parseCheckoutRequest(request)).toEqual(request);
  });

  it("refuses anything else, so nothing unexpected reaches the database or Stripe", () => {
    for (const bad of [
      null,
      "x",
      { ...request, lines: [] },
      { ...request, lines: Array(31).fill(cake) },
      { ...request, lines: [{ ...cake, qty: 0 }] },
      { ...request, lines: [{ ...cake, qty: 2.5 }] },
      { ...request, lines: [{ ...cake, message: "x".repeat(31) }] },
      { ...request, details: { ...details, fulfilment: "drone" } },
      { ...request, details: { ...details, name: "x".repeat(201) } },
      { ...request, previousCheckoutId: "1 or 1=1" },
    ]) {
      expect(parseCheckoutRequest(bad)).toBeNull();
    }
  });

  it("drops any amount a browser adds", () => {
    const parsed = parseCheckoutRequest({ ...request, amountCents: 1, totalCents: 1 });
    expect(parsed).not.toHaveProperty("amountCents");
  });
});
