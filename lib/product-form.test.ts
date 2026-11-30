import { describe, expect, it } from "vitest";
import {
  describeField,
  fieldId,
  moveItem,
  parsePrice,
  priceInputValue,
  removeOptionAt,
  validateNewProduct,
  validateProductForm,
  withDefaultOption,
  wordCount,
  type OptionValues,
  type ProductFormValues,
} from "./product-form";

const categoryIds = ["cat-1", "cat-2"];

function form(changes: Partial<ProductFormValues> = {}): ProductFormValues {
  return {
    name: "Strawberry Charlotte",
    categoryId: "cat-1",
    notes: "Vanilla chiffon · strawberry · chantilly",
    description: "Our namesake.",
    ingredients: "",
    badge: "Signature",
    tags: ["birthdays"],
    tint: "strawberry",
    status: "available",
    allowsMessage: true,
    sizes: [{ key: "s1", id: "size-1", label: "6″", detail: "Serves 6–8", price: "48", isSample: true }],
    groups: [
      {
        key: "g1",
        id: "group-1",
        name: "Sponge",
        options: [
          { key: "o1", id: "opt-1", name: "Vanilla chiffon", isDefault: true },
          { key: "o2", id: "opt-2", name: "Dark chocolate", isDefault: false },
        ],
      },
    ],
    ...changes,
  };
}

function errorsFor(values: ProductFormValues) {
  const result = validateProductForm(values, { categoryIds, canLeaveHidden: true });
  if (result.ok) throw new Error("expected errors");
  return result.errors;
}

describe("parsePrice", () => {
  it.each([
    ["48", 4800],
    ["66.50", 6650],
    ["66.5", 6650],
    ["4.05", 405],
    ["$48", 4800],
    [" 0.99 ", 99],
    ["0", 0],
  ])("reads %j as %i cents", (text, cents) => {
    expect(parsePrice(text)).toBe(cents);
  });

  it.each(["", "abc", "4.999", "-5", "1,000", "12.", ".5", "100000", "4 8"])("rejects %j", (text) => {
    expect(parsePrice(text)).toBeNull();
  });
});

describe("priceInputValue", () => {
  it("always shows two decimals", () => {
    expect(priceInputValue(4800)).toBe("48.00");
    expect(priceInputValue(6650)).toBe("66.50");
    expect(priceInputValue(405)).toBe("4.05");
  });

  it("round-trips through parsePrice", () => {
    for (const cents of [1, 99, 450, 4800, 9_999_900]) expect(parsePrice(priceInputValue(cents))).toBe(cents);
  });
});

describe("wordCount", () => {
  it("counts words however they are spaced", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount("  Eggless   option ")).toBe(2);
  });
});

describe("validateProductForm", () => {
  it("accepts a good form and returns trimmed values with prices in cents", () => {
    const result = validateProductForm(
      form({ name: "  Strawberry Charlotte ", badge: " Eggless   option ", sizes: [{ ...form().sizes[0], price: "66.50" }] }),
      { categoryIds, canLeaveHidden: true },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.name).toBe("Strawberry Charlotte");
    expect(result.input.badge).toBe("Eggless option");
    expect(result.input.sizes[0]).toEqual({ id: "size-1", label: "6″", detail: "Serves 6–8", priceCents: 6650, isSample: true });
  });

  it("keeps IDs of existing Sizes and Options and leaves new ones null", () => {
    const base = form();
    const result = validateProductForm(
      form({
        sizes: [...base.sizes, { key: "s2", id: null, label: "8″", detail: "", price: "64", isSample: false }],
        groups: [
          {
            ...base.groups[0],
            options: [...base.groups[0].options, { key: "o3", id: null, name: "Eggless", isDefault: false }],
          },
        ],
      }),
      { categoryIds, canLeaveHidden: true },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.sizes.map((s) => s.id)).toEqual(["size-1", null]);
    expect(result.input.groups[0].options.map((o) => o.id)).toEqual(["opt-1", "opt-2", null]);
  });

  it("turns an empty badge into none", () => {
    const result = validateProductForm(form({ badge: "  " }), { categoryIds, canLeaveHidden: true });
    expect(result.ok && result.input.badge).toBeNull();
  });

  it("needs a name", () => {
    expect(errorsFor(form({ name: "   " }))).toEqual({ name: "Enter a name." });
  });

  it("needs a Category that exists", () => {
    expect(errorsFor(form({ categoryId: "gone" })).categoryId).toBe("Choose a Category.");
  });

  it("allows a badge of up to three words, not four", () => {
    expect(validateProductForm(form({ badge: "Small batch bake" }), { categoryIds, canLeaveHidden: true }).ok).toBe(true);
    expect(errorsFor(form({ badge: "Small batch bake daily" })).badge).toBe("Use 3 words or fewer.");
  });

  it("only takes Tags, Tints and Statuses from the fixed lists", () => {
    const errors = errorsFor(form({ tags: ["birthdays", "parties"], tint: "teal", status: "gone" }));
    expect(errors.tags).toBeDefined();
    expect(errors.tint).toBeDefined();
    expect(errors.status).toBeDefined();
  });

  describe("Sizes", () => {
    it("needs at least one", () => {
      expect(errorsFor(form({ sizes: [] })).sizes).toBe("Add at least one Size.");
    });

    it("needs a label and a price on each, and points at the one that is wrong", () => {
      const size = form().sizes[0];
      const errors = errorsFor(
        form({ sizes: [size, { ...size, key: "s2", id: null, label: " ", price: "" }, { ...size, key: "s3", id: null, price: "abc" }] }),
      );
      expect(errors).toEqual({
        "sizes.1.label": "Enter a label.",
        "sizes.1.price": "Enter a price.",
        "sizes.2.price": "Enter a price such as 48 or 48.50.",
      });
    });

    it("does not take a price of nothing", () => {
      expect(errorsFor(form({ sizes: [{ ...form().sizes[0], price: "0" }] }))["sizes.0.price"]).toBe(
        "Enter a price above $0.",
      );
    });

    it("lets the detail line be empty", () => {
      expect(validateProductForm(form({ sizes: [{ ...form().sizes[0], detail: "" }] }), { categoryIds, canLeaveHidden: true }).ok).toBe(true);
    });
  });

  describe("Choice groups", () => {
    const group = () => form().groups[0];

    it("are optional", () => {
      expect(validateProductForm(form({ groups: [] }), { categoryIds, canLeaveHidden: true }).ok).toBe(true);
    });

    it("need a name", () => {
      expect(errorsFor(form({ groups: [{ ...group(), name: "" }] }))["groups.0.name"]).toBe("Enter a name.");
    });

    it("need at least two Options", () => {
      const errors = errorsFor(form({ groups: [{ ...group(), options: [group().options[0]] }] }));
      expect(errors["groups.0.options"]).toBe("Add at least two Options.");
    });

    it("need exactly one default Option", () => {
      const [first, second] = group().options;
      expect(errorsFor(form({ groups: [{ ...group(), options: [{ ...first, isDefault: false }, second] }] }))["groups.0.options"]).toBe(
        "Choose one default Option.",
      );
      expect(errorsFor(form({ groups: [{ ...group(), options: [first, { ...second, isDefault: true }] }] }))["groups.0.options"]).toBe(
        "Choose one default Option.",
      );
    });

    it("need a name on every Option", () => {
      const [first, second] = group().options;
      const errors = errorsFor(form({ groups: [{ ...group(), options: [first, { ...second, name: " " }] }] }));
      expect(errors).toEqual({ "groups.0.options.1.name": "Enter a name." });
    });
  });

  it("lists errors in the order the fields appear", () => {
    const errors = errorsFor(form({ name: "", badge: "one two three four", sizes: [] }));
    expect(Object.keys(errors)).toEqual(["name", "badge", "sizes"]);
  });
});

describe("fieldId", () => {
  it("makes an id from an error path", () => {
    expect(fieldId("sizes.0.price")).toBe("field-sizes-0-price");
    expect(fieldId("name")).toBe("field-name");
  });
});

describe("moveItem", () => {
  it("moves an item up or down", () => {
    expect(moveItem(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
  });

  it("leaves the list alone at the ends", () => {
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 2)).toEqual(["a", "b"]);
  });

  it("does not change the list it was given", () => {
    const list = ["a", "b"];
    moveItem(list, 0, 1);
    expect(list).toEqual(["a", "b"]);
  });
});

describe("Option defaults", () => {
  const options = (): OptionValues[] => [
    { key: "1", id: "1", name: "A", isDefault: false },
    { key: "2", id: "2", name: "B", isDefault: true },
    { key: "3", id: "3", name: "C", isDefault: false },
  ];

  it("removing the default makes the first Option left the default", () => {
    expect(removeOptionAt(options(), 1).map((o) => [o.name, o.isDefault])).toEqual([
      ["A", true],
      ["C", false],
    ]);
  });

  it("removing another Option keeps the default where it is", () => {
    expect(removeOptionAt(options(), 0).map((o) => [o.name, o.isDefault])).toEqual([
      ["B", true],
      ["C", false],
    ]);
  });

  it("choosing a default leaves exactly one", () => {
    expect(withDefaultOption(options(), 2).map((o) => o.isDefault)).toEqual([false, false, true]);
  });
});

describe("describeField", () => {
  it("names fields the way the form does", () => {
    expect(describeField("name")).toBe("Name");
    expect(describeField("sizes.1.price")).toBe("Size 2 price");
    expect(describeField("groups.0.name")).toBe("Choice group 1 name");
    expect(describeField("groups.0.options")).toBe("Choice group 1 Options");
    expect(describeField("groups.2.options.1.name")).toBe("Choice group 3 Option 2");
  });
});

describe("a Product with no image", () => {
  const noImage = { categoryIds, canLeaveHidden: false };

  it("cannot be Available or Sold out, and the Status says why", () => {
    for (const status of ["available", "sold-out"]) {
      const result = validateProductForm(form({ status }), noImage);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.status).toBe("Add a photo before this Product can be Available or Sold out.");
    }
  });

  it("can stay Hidden and be saved", () => {
    expect(validateProductForm(form({ status: "hidden" }), noImage).ok).toBe(true);
  });
});

describe("validateNewProduct", () => {
  it("needs a name and one of the Categories", () => {
    expect(validateNewProduct({ name: "", categoryId: "cat-1" }, categoryIds)).toEqual({
      ok: false,
      errors: { name: "Enter a name." },
    });
    expect(validateNewProduct({ name: "Vanilla Cupcakes", categoryId: "nope" }, categoryIds)).toEqual({
      ok: false,
      errors: { categoryId: "Choose a Category." },
    });
  });

  it("trims the name", () => {
    expect(validateNewProduct({ name: "  Vanilla Cupcakes ", categoryId: "cat-2" }, categoryIds)).toEqual({
      ok: true,
      input: { name: "Vanilla Cupcakes", categoryId: "cat-2" },
    });
  });

  it("keeps the name short", () => {
    const result = validateNewProduct({ name: "a".repeat(121), categoryId: "cat-1" }, categoryIds);
    expect(result).toEqual({ ok: false, errors: { name: "Use 120 characters or fewer." } });
  });
});
