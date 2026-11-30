import { describe, expect, it } from "vitest";
import { buildFilters, fromPriceCents, matchesFilter } from "./catalogue";

describe("fromPriceCents", () => {
  it("is the lowest Size price, wherever it sits in the order", () => {
    expect(fromPriceCents([{ priceCents: 8600 }, { priceCents: 4800 }, { priceCents: 6400 }])).toBe(4800);
  });

  it("is the price itself when there is one Size", () => {
    expect(fromPriceCents([{ priceCents: 2800 }])).toBe(2800);
  });

  it("keeps cents", () => {
    expect(fromPriceCents([{ priceCents: 450 }, { priceCents: 500 }])).toBe(450);
  });
});

const cakes = { id: "c1", name: "Signature cakes", shortName: "Cakes" };
const petitsCategory = { id: "c2", name: "Petits gâteaux", shortName: "Petits" };
const unnamed = { id: "c3", name: "Cupcakes", shortName: null };

describe("buildFilters", () => {
  const labelsFor = (filters: ReturnType<typeof buildFilters>, surface: "desktop" | "mobile") =>
    filters.filter((f) => f.show === "both" || f.show === surface).map((f) => f.label);

  it("shows All · Cakes · Petits · Eggless on desktop", () => {
    expect(labelsFor(buildFilters([cakes, petitsCategory]), "desktop")).toEqual([
      "All",
      "Cakes",
      "Petits",
      "Eggless",
    ]);
  });

  it("shows All · Cakes · Petits · Weddings · Gift boxes on mobile", () => {
    expect(labelsFor(buildFilters([cakes, petitsCategory]), "mobile")).toEqual([
      "All",
      "Cakes",
      "Petits",
      "Weddings",
      "Gift boxes",
    ]);
  });

  it("lists Categories in the order given and falls back to the full name", () => {
    expect(labelsFor(buildFilters([petitsCategory, unnamed, cakes]), "desktop")).toEqual([
      "All",
      "Petits",
      "Cupcakes",
      "Cakes",
      "Eggless",
    ]);
  });

  it("puts a new Category's filter after the existing Categories and before the Tag filters, on phones too", () => {
    expect(labelsFor(buildFilters([cakes, petitsCategory, unnamed]), "mobile")).toEqual([
      "All",
      "Cakes",
      "Petits",
      "Cupcakes",
      "Weddings",
      "Gift boxes",
    ]);
  });

  it("has a unique id for every filter", () => {
    const ids = buildFilters([cakes, petitsCategory]).map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("matchesFilter", () => {
  const filters = buildFilters([cakes, petitsCategory]);
  const id = (label: string) => filters.find((f) => f.label === label)!.id;

  const strawberryCake = { categoryId: "c1", tags: ["birthdays", "weddings"] as const };
  const lemonCake = { categoryId: "c1", tags: ["eggless", "weddings"] as const };
  const petitsBox = { categoryId: "c2", tags: ["gift-boxes"] as const };

  it("matches everything for All", () => {
    expect(matchesFilter(id("All"), strawberryCake)).toBe(true);
    expect(matchesFilter(id("All"), { categoryId: "c1", tags: [] })).toBe(true);
  });

  it("matches a Category filter by Category", () => {
    expect(matchesFilter(id("Cakes"), strawberryCake)).toBe(true);
    expect(matchesFilter(id("Cakes"), petitsBox)).toBe(false);
    expect(matchesFilter(id("Petits"), petitsBox)).toBe(true);
  });

  it("matches Eggless, Weddings and Gift boxes by Tag", () => {
    expect(matchesFilter(id("Eggless"), lemonCake)).toBe(true);
    expect(matchesFilter(id("Eggless"), strawberryCake)).toBe(false);
    expect(matchesFilter(id("Weddings"), strawberryCake)).toBe(true);
    expect(matchesFilter(id("Weddings"), petitsBox)).toBe(false);
    expect(matchesFilter(id("Gift boxes"), petitsBox)).toBe(true);
  });

  it("does not look at Tags for a Category filter, or at the Category for a Tag filter", () => {
    expect(matchesFilter(id("Cakes"), { categoryId: "c2", tags: [] })).toBe(false);
    expect(matchesFilter(id("Eggless"), { categoryId: "c1", tags: [] })).toBe(false);
  });
});
