import { describe, expect, it } from "vitest";
import {
  addLine,
  clampQty,
  DELIVERY_FEE_CENTS,
  lineId,
  MAX_QTY,
  MIN_QTY,
  parseStoredBag,
  resolveBag,
  type BagCatalogue,
  type BagLine,
  type NewBagLine,
} from "./bag";

/** Two Products as the Bag page would receive them: visible ones only. */
const catalogue: BagCatalogue = [
  {
    slug: "strawberry-charlotte",
    name: "Strawberry Charlotte",
    soldOut: false,
    allowsMessage: false,
    sizes: [
      { id: "s-6", label: "6″", detail: "Serves 6–8", priceCents: 4800 },
      { id: "s-8", label: "8″", detail: "Serves 10–12", priceCents: 6400 },
    ],
    choiceGroups: [
      {
        id: "g-sponge",
        name: "Sponge",
        options: [
          { id: "o-vanilla", name: "Vanilla chiffon" },
          { id: "o-dark", name: "Dark chocolate" },
        ],
      },
    ],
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

const strawberry: NewBagLine = {
  slug: "strawberry-charlotte",
  name: "Strawberry Charlotte",
  sizeId: "s-6",
  options: { "g-sponge": "o-vanilla" },
  message: "",
  qty: 1,
};

const petits: NewBagLine = {
  slug: "rose-pistachio-petits",
  name: "Rose Pistachio Petits",
  sizeId: "s-box",
  options: {},
  message: "",
  qty: 1,
};

function line(overrides: Partial<NewBagLine> = {}): BagLine {
  const item = { ...strawberry, ...overrides };
  return { ...item, id: lineId(item) };
}

describe("clampQty", () => {
  it("keeps quantities between 1 and 9", () => {
    expect(MIN_QTY).toBe(1);
    expect(MAX_QTY).toBe(9);
    expect(clampQty(1)).toBe(1);
    expect(clampQty(5)).toBe(5);
    expect(clampQty(9)).toBe(9);
  });

  it("raises anything below 1 to 1 and lowers anything above 9 to 9", () => {
    expect(clampQty(0)).toBe(1);
    expect(clampQty(-3)).toBe(1);
    expect(clampQty(10)).toBe(9);
  });

  it("rounds to a whole number", () => {
    expect(clampQty(2.4)).toBe(2);
    expect(clampQty(2.6)).toBe(3);
  });
});

describe("merging Bag lines", () => {
  it("adds a new line to an empty Bag", () => {
    expect(addLine([], strawberry)).toEqual([line()]);
  });

  it("merges a line with the same Product, Size, Options and Message, adding the quantities", () => {
    const items = addLine([line({ qty: 2 })], { ...strawberry, qty: 3 });
    expect(items).toHaveLength(1);
    expect(items[0].qty).toBe(5);
  });

  it("merges when Options are listed in a different order", () => {
    const a = { "g-sponge": "o-vanilla", "g-frosting": "o-butter" };
    const b = { "g-frosting": "o-butter", "g-sponge": "o-vanilla" };
    const items = addLine([line({ options: a })], { ...strawberry, options: b });
    expect(items).toHaveLength(1);
    expect(items[0].qty).toBe(2);
  });

  it("merges messages that differ only by surrounding whitespace, and stores the trimmed one", () => {
    const items = addLine([line({ message: "Hello" })], { ...strawberry, message: "  Hello " });
    expect(items).toHaveLength(1);
    expect(items[0].message).toBe("Hello");
  });

  it("keeps a separate line when the Size, an Option or the Message differs", () => {
    let items = addLine([], strawberry);
    items = addLine(items, { ...strawberry, sizeId: "s-8" });
    items = addLine(items, { ...strawberry, options: { "g-sponge": "o-dark" } });
    items = addLine(items, { ...strawberry, message: "Hello" });
    expect(items).toHaveLength(4);
  });

  it("keeps a separate line for a different Product", () => {
    const items = addLine([line()], petits);
    expect(items.map((i) => i.slug)).toEqual(["strawberry-charlotte", "rose-pistachio-petits"]);
  });

  it("caps a merged quantity at 9 and clamps a new line into 1–9", () => {
    expect(addLine([line({ qty: 8 })], { ...strawberry, qty: 5 })[0].qty).toBe(9);
    expect(addLine([], { ...strawberry, qty: 20 })[0].qty).toBe(9);
    expect(addLine([], { ...strawberry, qty: 0 })[0].qty).toBe(1);
  });

  it("does not change the list it is given", () => {
    const before = [line({ qty: 2 })];
    const snapshot = structuredClone(before);
    addLine(before, strawberry);
    expect(before).toEqual(snapshot);
  });
});

describe("pricing the Bag", () => {
  it("prices a line from today's Size price and shows its Size and Option names", () => {
    const { lines, subtotalCents, totalCents } = resolveBag([line({ qty: 2 })], catalogue, "collection");
    expect(lines).toHaveLength(1);
    const [resolved] = lines;
    expect(resolved.status).toBe("available");
    if (resolved.status !== "available") return;
    expect(resolved.size.label).toBe("6″");
    expect(resolved.optionNames).toEqual(["Vanilla chiffon"]);
    expect(resolved.unitPriceCents).toBe(4800);
    expect(resolved.totalCents).toBe(9600);
    expect(subtotalCents).toBe(9600);
    expect(totalCents).toBe(9600);
  });

  it("uses the current price when it has changed since the line was added", () => {
    const repriced: BagCatalogue = [
      { ...catalogue[0], sizes: [{ ...catalogue[0].sizes[0], priceCents: 5050 }, catalogue[0].sizes[1]] },
    ];
    expect(resolveBag([line()], repriced, "collection").subtotalCents).toBe(5050);
  });

  it("adds the delivery fee for delivery, and nothing for collection", () => {
    const lines = [line(), addLine([], petits)[0]];
    expect(resolveBag(lines, catalogue, "collection").feeCents).toBe(0);
    const delivery = resolveBag(lines, catalogue, "delivery");
    expect(DELIVERY_FEE_CENTS).toBe(800);
    expect(delivery.subtotalCents).toBe(7650);
    expect(delivery.feeCents).toBe(800);
    expect(delivery.totalCents).toBe(8450);
  });

  it("charges no delivery fee for an empty Bag", () => {
    expect(resolveBag([], catalogue, "delivery")).toMatchObject({ subtotalCents: 0, feeCents: 0, totalCents: 0 });
  });
});

describe("Unavailable Bag lines", () => {
  const unavailable = (lines: BagLine[], cat: BagCatalogue = catalogue) =>
    resolveBag(lines, cat, "collection").lines.map((l) => l.status);

  it("is unavailable when the Product is missing (Hidden, in a hidden Category, or gone)", () => {
    expect(unavailable([line()], [catalogue[1]])).toEqual(["unavailable"]);
  });

  it("is unavailable when the Product is Sold out", () => {
    expect(unavailable([line()], [{ ...catalogue[0], soldOut: true }])).toEqual(["unavailable"]);
  });

  it("is unavailable when its Size no longer exists", () => {
    expect(unavailable([line({ sizeId: "s-gone" })])).toEqual(["unavailable"]);
  });

  it("is unavailable when an Option it chose no longer exists", () => {
    expect(unavailable([line({ options: { "g-sponge": "o-gone" } })])).toEqual(["unavailable"]);
  });

  it("is unavailable when its Choice group no longer exists", () => {
    expect(unavailable([line({ options: { "g-sponge": "o-vanilla", "g-gone": "o-x" } })])).toEqual(["unavailable"]);
  });

  it("is unavailable when the Product has gained a Choice group the line never picked", () => {
    expect(unavailable([line({ options: {} })])).toEqual(["unavailable"]);
  });

  it("keeps the line, with the name it was added under", () => {
    const [resolved] = resolveBag([line()], [], "collection").lines;
    expect(resolved.status).toBe("unavailable");
    expect(resolved.line.name).toBe("Strawberry Charlotte");
  });

  it("is left out of the total and the delivery fee, while available lines still count", () => {
    const lines = [line(), addLine([], petits)[0]];
    const result = resolveBag(lines, [catalogue[1]], "delivery");
    expect(result.lines.map((l) => l.status)).toEqual(["unavailable", "available"]);
    expect(result.subtotalCents).toBe(2850);
    expect(result.totalCents).toBe(3650);
  });

  it("charges no delivery fee when every line is unavailable", () => {
    expect(resolveBag([line()], [], "delivery")).toMatchObject({ subtotalCents: 0, feeCents: 0, totalCents: 0 });
  });

  it("keeps the order of the lines", () => {
    const lines = [addLine([], petits)[0], line()];
    expect(resolveBag(lines, [], "collection").lines.map((l) => l.line.slug)).toEqual([
      "rose-pistachio-petits",
      "strawberry-charlotte",
    ]);
  });
});

describe("a Bag saved earlier", () => {
  const stored = (extra: object) => ({
    slug: "strawberry-charlotte",
    name: "Strawberry Charlotte",
    sizeId: "s-6",
    options: { "g-sponge": "o-vanilla" },
    message: "",
    qty: 1,
    ...extra,
  });

  it("still opens when its lines have dates and it was for Pickup; lines that differed only by date merge", () => {
    const raw = JSON.stringify({
      items: [stored({ date: "2027-06-15" }), stored({ date: "2027-07-01", qty: 2 })],
      mode: "pickup",
    });
    expect(parseStoredBag(raw)).toEqual({ items: [line({ qty: 3 })], mode: "collection", date: "", window: null });
  });

  it("keeps every item when merged lines hold more than 9, in further lines of at most 9", () => {
    const raw = JSON.stringify({
      items: [
        stored({ date: "2027-06-15", qty: 9 }),
        stored({ date: "2027-07-01", qty: 7 }),
        stored({ date: "2027-07-02", qty: 5 }),
      ],
    });
    const { items } = parseStoredBag(raw);
    expect(items.map((i) => i.qty)).toEqual([9, 9, 3]);
    expect(new Set(items.map((i) => i.id)).size).toBe(3);
    expect(items[0].id).toBe(line().id);

    // Saved again and read again, nothing is lost or moved.
    expect(parseStoredBag(JSON.stringify({ items })).items).toEqual(items);
  });

  it("never gives a further line the id of another line's Message", () => {
    const raw = JSON.stringify({ items: [stored({ qty: 9 }), stored({ qty: 1 }), stored({ message: "|2" })] });
    const { items } = parseStoredBag(raw);
    expect(new Set(items.map((i) => i.id)).size).toBe(3);
  });

  it("keeps Delivery, the date and the Time window", () => {
    const raw = JSON.stringify({ items: [], mode: "delivery", date: "2027-06-15", window: 14 });
    expect(parseStoredBag(raw)).toEqual({ items: [], mode: "delivery", date: "2027-06-15", window: 14 });
  });

  it("drops a Time window that does not exist, and survives nonsense", () => {
    expect(parseStoredBag(JSON.stringify({ window: 9 })).window).toBeNull();
    expect(parseStoredBag("{oh no")).toEqual({ items: [], mode: "collection", date: "", window: null });
    expect(parseStoredBag(null).items).toEqual([]);
  });
});
