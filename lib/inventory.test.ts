import { describe, expect, it } from "vitest";
import { filterInventory, groupInventory, lowestSize } from "./inventory";

describe("lowestSize", () => {
  it("is the cheapest Size wherever it sits", () => {
    const sizes = [{ priceCents: 6400 }, { priceCents: 4800 }, { priceCents: 8600 }];
    expect(lowestSize(sizes)).toBe(sizes[1]);
  });

  it("keeps the first of equal prices", () => {
    const sizes = [{ priceCents: 500, tag: "a" }, { priceCents: 500, tag: "b" }];
    expect(lowestSize(sizes)?.tag).toBe("a");
  });

  it("is null without Sizes", () => {
    expect(lowestSize([])).toBeNull();
  });
});

describe("groupInventory", () => {
  const product = (over: Partial<Parameters<typeof groupInventory>[1][number]>) => ({
    id: "p",
    slug: "p",
    name: "P",
    status: "available" as const,
    tint: "strawberry",
    categoryId: "c1",
    position: 0,
    sizes: [{ priceCents: 4800, isSample: true }],
    mainPhotoUrl: null,
    ...over,
  });

  it("lists Categories in position order, hidden ones included and marked", () => {
    const groups = groupInventory(
      [
        { id: "c2", name: "Petits", hidden: true, position: 1 },
        { id: "c1", name: "Cakes", hidden: false, position: 0 },
      ],
      [],
    );
    expect(groups.map((g) => [g.name, g.hidden])).toEqual([
      ["Cakes", false],
      ["Petits", true],
    ]);
  });

  it("lists Products by position within their Category, whatever their Status", () => {
    const groups = groupInventory(
      [{ id: "c1", name: "Cakes", hidden: false, position: 0 }],
      [
        product({ id: "b", name: "B", position: 1, status: "hidden" }),
        product({ id: "a", name: "A", position: 0, status: "sold-out" }),
        product({ id: "x", name: "Elsewhere", categoryId: "c9" }),
      ],
    );
    expect(groups[0].products.map((p) => [p.name, p.status])).toEqual([
      ["A", "sold-out"],
      ["B", "hidden"],
    ]);
  });

  it("shows the lowest price and whether it is a Sample price", () => {
    const [category] = groupInventory(
      [{ id: "c1", name: "Cakes", hidden: false, position: 0 }],
      [
        product({
          sizes: [
            { priceCents: 6400, isSample: true },
            { priceCents: 4800, isSample: false },
          ],
        }),
      ],
    );
    expect(category.products[0]).toMatchObject({ sizeCount: 2, fromPriceCents: 4800, fromIsSample: false });
  });

  it("has no price for a Product without Sizes", () => {
    const [category] = groupInventory(
      [{ id: "c1", name: "Cakes", hidden: false, position: 0 }],
      [product({ sizes: [] })],
    );
    expect(category.products[0]).toMatchObject({ sizeCount: 0, fromPriceCents: null, fromIsSample: false });
  });

  it("shows the main photo, or none", () => {
    const [category] = groupInventory(
      [{ id: "c1", name: "Cakes", hidden: false, position: 0 }],
      [
        product({ id: "a", position: 0 }),
        product({ id: "b", position: 1, mainPhotoUrl: "http://x/y.jpg" }),
      ],
    );
    expect(category.products.map((p) => p.photoUrl)).toEqual([null, "http://x/y.jpg"]);
  });
});

describe("searching Products in Inventory", () => {
  const named = (id: string, name: string) => ({
    id,
    slug: id,
    name,
    status: "hidden" as const,
    tint: "lemon",
    sizeCount: 0,
    fromPriceCents: null,
    fromIsSample: false,
    photoUrl: null,
  });
  const categories = [
    { id: "a", name: "Cakes", hidden: false, products: [named("1", "Lemon Lavender"), named("2", "Midnight Chocolate")] },
    { id: "b", name: "Petits gâteaux", hidden: true, products: [named("3", "Citron Gâteau")] },
  ];
  const names = (query: string) => filterInventory(categories, query).flatMap((c) => c.products.map((p) => p.name));

  it("keeps the Products whose name matches, Hidden ones included, and drops empty Categories", () => {
    expect(names("gateau")).toEqual(["Citron Gâteau"]);
    expect(filterInventory(categories, "lemon").map((c) => c.name)).toEqual(["Cakes"]);
  });

  it("keeps everything for an empty search", () => {
    expect(filterInventory(categories, "  ")).toEqual(categories);
  });
});
