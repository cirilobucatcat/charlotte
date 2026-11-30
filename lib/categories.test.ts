import { describe, expect, it } from "vitest";
import { deleteBlocker, moveId, validateCategoryForm } from "./categories";

describe("moveId", () => {
  const ids = ["cakes", "petits", "cupcakes"];

  it("moves an ID up one place", () => {
    expect(moveId(ids, "petits", "up")).toEqual(["petits", "cakes", "cupcakes"]);
  });

  it("moves an ID down one place", () => {
    expect(moveId(ids, "petits", "down")).toEqual(["cakes", "cupcakes", "petits"]);
  });

  it("leaves the order alone at either end", () => {
    expect(moveId(ids, "cakes", "up")).toEqual(ids);
    expect(moveId(ids, "cupcakes", "down")).toEqual(ids);
  });

  it("leaves the order alone for an ID that is not in the list, and does not change the list it was given", () => {
    expect(moveId(ids, "gone", "up")).toEqual(ids);
    expect(ids).toEqual(["cakes", "petits", "cupcakes"]);
  });
});

describe("deleteBlocker", () => {
  it("lets an empty Category be deleted", () => {
    expect(deleteBlocker(0)).toBeNull();
  });

  it("says why a Category with one Product cannot be, with the count", () => {
    expect(deleteBlocker(1)).toBe("It has 1 Product, Hidden ones included. Move it to another Category first.");
  });

  it("says why a Category with several Products cannot be, with the count", () => {
    expect(deleteBlocker(3)).toBe("It has 3 Products, Hidden ones included. Move them to another Category first.");
  });
});

describe("validateCategoryForm", () => {
  it("accepts a name and a short name, trimmed", () => {
    expect(validateCategoryForm({ name: "  Cupcakes ", shortName: " Cakes  " })).toEqual({
      ok: true,
      input: { name: "Cupcakes", shortName: "Cakes" },
    });
  });

  it("treats an empty short name as none, so the filter falls back to the name", () => {
    expect(validateCategoryForm({ name: "Cupcakes", shortName: "   " })).toEqual({
      ok: true,
      input: { name: "Cupcakes", shortName: null },
    });
  });

  it("asks for a name", () => {
    expect(validateCategoryForm({ name: "  ", shortName: "" })).toEqual({
      ok: false,
      errors: { name: "Enter a name." },
    });
  });

  it("limits both names, and says so beside the field that is too long", () => {
    const result = validateCategoryForm({ name: "a".repeat(81), shortName: "b".repeat(31) });
    expect(result).toEqual({
      ok: false,
      errors: { name: "Use 80 characters or fewer.", shortName: "Use 30 characters or fewer." },
    });
  });
});
