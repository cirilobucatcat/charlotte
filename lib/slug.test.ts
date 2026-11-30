import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "./slug";

describe("slugify", () => {
  it("lower-cases and joins words with hyphens", () => {
    expect(slugify("Vanilla Cupcakes")).toBe("vanilla-cupcakes");
  });

  it("folds accents to plain letters", () => {
    expect(slugify("Petits gâteaux")).toBe("petits-gateaux");
    expect(slugify("Crème brûlée")).toBe("creme-brulee");
  });

  it("folds letters that have no accent to strip", () => {
    expect(slugify("Smørrebrød œuf Straße")).toBe("smorrebrod-oeuf-strasse");
  });

  it("turns punctuation and runs of spaces into single hyphens, never leading or trailing", () => {
    expect(slugify("  Rose & Pistachio -- (Box of 6)!  ")).toBe("rose-pistachio-box-of-6");
  });

  it("falls back to 'product' when no letter or digit is left", () => {
    expect(slugify("!!!")).toBe("product");
    expect(slugify("蛋糕")).toBe("product");
  });

  it("keeps a long name to a reasonable length without ending on a hyphen", () => {
    const slug = slugify("a ".repeat(100));
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("uniqueSlug", () => {
  it("uses the plain slug when it is free", () => {
    expect(uniqueSlug("Vanilla Cupcakes", ["strawberry-charlotte"])).toBe("vanilla-cupcakes");
  });

  it("appends -2 when the slug is taken", () => {
    expect(uniqueSlug("Vanilla Cupcakes", ["vanilla-cupcakes"])).toBe("vanilla-cupcakes-2");
  });

  it("goes on to -3, -4 and so on, skipping the ones in use", () => {
    expect(uniqueSlug("Vanilla Cupcakes", ["vanilla-cupcakes", "vanilla-cupcakes-2"])).toBe("vanilla-cupcakes-3");
    expect(uniqueSlug("Vanilla Cupcakes", ["vanilla-cupcakes", "vanilla-cupcakes-3"])).toBe("vanilla-cupcakes-2");
  });

  it("compares the slug a name makes, not the name", () => {
    expect(uniqueSlug("Strawberry  Charlotte!", ["strawberry-charlotte"])).toBe("strawberry-charlotte-2");
  });

  it("keeps the whole slug within the length limit when it adds a number", () => {
    const base = slugify("a ".repeat(100));
    expect(uniqueSlug("a ".repeat(100), [base]).length).toBeLessThanOrEqual(60);
    expect(uniqueSlug("a ".repeat(100), [base])).toMatch(/-2$/);
  });
});
