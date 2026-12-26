import { describe, expect, it } from "vitest";
import { searchProducts, type SearchEntry } from "./search";

const entry = (name: string, over: Partial<SearchEntry> = {}): SearchEntry => ({
  slug: name.toLowerCase().replaceAll(" ", "-"),
  name,
  notes: "",
  ingredients: "",
  category: { name: "Signature cakes", shortName: "Cakes" },
  tags: [],
  soldOut: false,
  tint: "strawberry",
  image: null,
  ...over,
});

const shop = [
  entry("Strawberry Charlotte", { notes: "Vanilla chiffon · strawberry · chantilly", tags: ["birthdays"] }),
  entry("Midnight Chocolate", { ingredients: "Dark cocoa sponge, morello cherries.", soldOut: true }),
  entry("Rose Pistachio Petits", {
    notes: "Box of six · rosewater · pistachio",
    category: { name: "Petits gâteaux", shortName: "Petits" },
    tags: ["gift-boxes"],
  }),
];
const found = (query: string) => searchProducts(shop, query).map((p) => p.name);

describe("searching the shop", () => {
  it("finds a Product by its name, from the first letters on", () => {
    expect(found("choc")).toEqual(["Midnight Chocolate"]);
  });

  it("finds by ingredients and Notes", () => {
    expect(found("morello")).toEqual(["Midnight Chocolate"]);
    expect(found("rosewater")).toEqual(["Rose Pistachio Petits"]);
  });

  it("finds by Category, ignoring case and accents", () => {
    expect(found("GATEAUX")).toEqual(["Rose Pistachio Petits"]);
  });

  it("finds by Tag, as the shop names it", () => {
    expect(found("gift box")).toEqual(["Rose Pistachio Petits"]);
    expect(found("birthday")).toEqual(["Strawberry Charlotte"]);
  });

  it("needs every word, and only matches the start of a word", () => {
    expect(found("vanilla strawberry")).toEqual(["Strawberry Charlotte"]);
    expect(found("vanilla pistachio")).toEqual([]);
    expect(found("ocolate")).toEqual([]);
  });

  it("puts Products whose name matches first", () => {
    const products = [entry("Lemon Cake", { notes: "cherry" }), entry("Cherry Cake")];
    expect(searchProducts(products, "cherry").map((p) => p.name)).toEqual(["Cherry Cake", "Lemon Cake"]);
  });

  it("finds Sold out Products, marked", () => {
    expect(searchProducts(shop, "midnight")[0].soldOut).toBe(true);
  });

  it("finds nothing for nothing", () => {
    expect(found("")).toEqual([]);
    expect(found("   ")).toEqual([]);
    expect(found("·")).toEqual([]);
  });
});
