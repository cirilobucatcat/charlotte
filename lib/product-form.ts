/*
 * The Product edit form: its values, and the validation shared by the form (so mistakes show before
 * anything is sent) and the server action (which never trusts the form). Plain functions, no React
 * and no database, so they are safe to import anywhere and are covered by unit tests.
 */

import { STATUSES, TAGS, TINTS, type Status, type TagId, type TintKey } from "./catalogue";
import { NO_IMAGE_MESSAGE } from "./photos";

export const MAX_BADGE_WORDS = 3;
export const MIN_OPTIONS = 2;
const MAX_NAME = 120;
const MAX_LABEL = 80;
const MAX_NOTES = 200;
const MAX_TEXT = 4000;
const MAX_SIZES = 20;
const MAX_GROUPS = 10;
const MAX_OPTIONS = 30;

export type SizeValues = {
  /** Only for React lists; never saved. */
  key: string;
  /** The saved Size's ID, or null for one added in this form. */
  id: string | null;
  label: string;
  detail: string;
  /** As typed, in dollars: "66.50". */
  price: string;
  isSample: boolean;
};

export type OptionValues = { key: string; id: string | null; name: string; isDefault: boolean };

export type GroupValues = { key: string; id: string | null; name: string; options: OptionValues[] };

/** Everything the edit form holds, as strings and booleans straight from its fields. */
export type ProductFormValues = {
  name: string;
  categoryId: string;
  notes: string;
  description: string;
  ingredients: string;
  badge: string;
  tags: string[];
  tint: string;
  status: string;
  allowsMessage: boolean;
  sizes: SizeValues[];
  groups: GroupValues[];
};

/** The same values once they are known to be valid: prices in cents, lists checked. */
export type ProductInput = {
  name: string;
  categoryId: string;
  notes: string;
  description: string;
  ingredients: string;
  badge: string | null;
  tags: TagId[];
  tint: TintKey;
  status: Status;
  allowsMessage: boolean;
  sizes: { id: string | null; label: string; detail: string; priceCents: number; isSample: boolean }[];
  groups: {
    id: string | null;
    name: string;
    options: { id: string | null; name: string; isDefault: boolean }[];
  }[];
};

/** Error messages by field path: "name", "sizes.0.price", "groups.1.options.0.name", "groups.1.options". */
export type FormErrors = Record<string, string>;

export type ProductValidation = { ok: true; input: ProductInput } | { ok: false; errors: FormErrors };

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/**
 * Dollars as typed ("66.50", "$48", "48.5") to cents, or null when it is not a price with at most
 * two decimals and at most five digits before them.
 */
export function parsePrice(text: string): number | null {
  const match = /^\$?\s*(\d{1,5})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Cents as an input value: "66.50" (always two decimals, so it reads as a price). */
export function priceInputValue(cents: number) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** An id for a form field, from its error path: "sizes.0.price" becomes "field-sizes-0-price". */
export const fieldId = (path: string) => `field-${path.replaceAll(".", "-")}`;

const tooLong = (limit: number) => `Use ${limit} characters or fewer.`;

/** Check a submitted form. Errors are in the order the fields appear, so the first is the first to fix. */
export function validateProductForm(
  values: ProductFormValues,
  context: {
    categoryIds: readonly string[];
    /** Whether the Product has a photo or built-in artwork; without one it must stay Hidden. */
    canLeaveHidden: boolean;
  },
): ProductValidation {
  const errors: FormErrors = {};

  const name = values.name.trim();
  if (!name) errors.name = "Enter a name.";
  else if (name.length > MAX_NAME) errors.name = tooLong(MAX_NAME);

  if (!context.categoryIds.includes(values.categoryId)) errors.categoryId = "Choose a Category.";

  const notes = values.notes.trim();
  if (notes.length > MAX_NOTES) errors.notes = tooLong(MAX_NOTES);
  const description = values.description.trim();
  if (description.length > MAX_TEXT) errors.description = tooLong(MAX_TEXT);
  const ingredients = values.ingredients.trim();
  if (ingredients.length > MAX_TEXT) errors.ingredients = tooLong(MAX_TEXT);

  const badge = values.badge.trim().replace(/\s+/g, " ");
  if (wordCount(badge) > MAX_BADGE_WORDS) errors.badge = `Use ${MAX_BADGE_WORDS} words or fewer.`;
  else if (badge.length > MAX_LABEL) errors.badge = tooLong(MAX_LABEL);

  if (!values.tags.every((tag) => (TAGS as readonly string[]).includes(tag))) {
    errors.tags = "Choose Tags from the list.";
  }
  if (!(values.tint in TINTS)) errors.tint = "Choose a Tint.";
  if (!(STATUSES as readonly string[]).includes(values.status)) errors.status = "Choose a Status.";
  else if (values.status !== "hidden" && !context.canLeaveHidden) errors.status = NO_IMAGE_MESSAGE;

  const sizes: ProductInput["sizes"] = [];
  if (values.sizes.length === 0) errors.sizes = "Add at least one Size.";
  else if (values.sizes.length > MAX_SIZES) errors.sizes = `Use ${MAX_SIZES} Sizes or fewer.`;
  values.sizes.forEach((size, i) => {
    const label = size.label.trim();
    if (!label) errors[`sizes.${i}.label`] = "Enter a label.";
    else if (label.length > MAX_LABEL) errors[`sizes.${i}.label`] = tooLong(MAX_LABEL);
    const detail = size.detail.trim();
    if (detail.length > MAX_LABEL) errors[`sizes.${i}.detail`] = tooLong(MAX_LABEL);

    const priceCents = parsePrice(size.price);
    if (!size.price.trim()) errors[`sizes.${i}.price`] = "Enter a price.";
    else if (priceCents === null) errors[`sizes.${i}.price`] = "Enter a price such as 48 or 48.50.";
    else if (priceCents === 0) errors[`sizes.${i}.price`] = "Enter a price above $0.";
    else sizes.push({ id: size.id, label, detail, priceCents, isSample: size.isSample });
  });

  const groups: ProductInput["groups"] = [];
  if (values.groups.length > MAX_GROUPS) errors.groups = `Use ${MAX_GROUPS} Choice groups or fewer.`;
  values.groups.forEach((group, g) => {
    const groupName = group.name.trim();
    if (!groupName) errors[`groups.${g}.name`] = "Enter a name.";
    else if (groupName.length > MAX_LABEL) errors[`groups.${g}.name`] = tooLong(MAX_LABEL);

    if (group.options.length < MIN_OPTIONS) {
      errors[`groups.${g}.options`] = "Add at least two Options.";
    } else if (group.options.length > MAX_OPTIONS) {
      errors[`groups.${g}.options`] = `Use ${MAX_OPTIONS} Options or fewer.`;
    } else if (group.options.filter((o) => o.isDefault).length !== 1) {
      errors[`groups.${g}.options`] = "Choose one default Option.";
    }
    group.options.forEach((option, o) => {
      const optionName = option.name.trim();
      if (!optionName) errors[`groups.${g}.options.${o}.name`] = "Enter a name.";
      else if (optionName.length > MAX_LABEL) errors[`groups.${g}.options.${o}.name`] = tooLong(MAX_LABEL);
    });

    groups.push({
      id: group.id,
      name: groupName,
      options: group.options.map((o) => ({ id: o.id, name: o.name.trim(), isDefault: o.isDefault })),
    });
  });

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    input: {
      name,
      categoryId: values.categoryId,
      notes,
      description,
      ingredients,
      badge: badge || null,
      tags: values.tags as TagId[],
      tint: values.tint as TintKey,
      status: values.status as Status,
      allowsMessage: values.allowsMessage,
      sizes,
      groups,
    },
  };
}

/** What "New Product" asks for: a name and a Category. Everything else starts empty and is filled in on the edit form. */
export type NewProductValues = { name: string; categoryId: string };

export type NewProductValidation =
  | { ok: true; input: NewProductValues }
  | { ok: false; errors: FormErrors };

export function validateNewProduct(values: NewProductValues, categoryIds: readonly string[]): NewProductValidation {
  const errors: FormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Enter a name.";
  else if (name.length > MAX_NAME) errors.name = tooLong(MAX_NAME);
  if (!categoryIds.includes(values.categoryId)) errors.categoryId = "Choose a Category.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, input: { name, categoryId: values.categoryId } };
}

/** A copy's name: "{name} (copy)", shortened so it still fits the name limit. */
export function copyName(name: string): string {
  const suffix = " (copy)";
  return `${name.trim().slice(0, MAX_NAME - suffix.length).trimEnd()}${suffix}`;
}

/** The list with the item at `from` moved to `to`; the list itself when either is out of range. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Remove an Option, keeping exactly one default: if the default went, the first left becomes it. */
export function removeOptionAt(list: readonly OptionValues[], index: number): OptionValues[] {
  const next = list.filter((_, i) => i !== index);
  if (next.length > 0 && !next.some((o) => o.isDefault)) next[0] = { ...next[0], isDefault: true };
  return next;
}

/** Make one Option the default of its group and none of the others. */
export function withDefaultOption(list: readonly OptionValues[], index: number): OptionValues[] {
  return list.map((o, i) => ({ ...o, isDefault: i === index }));
}

/** What an error path is called in the error summary: "sizes.1.price" is "Size 2 price". */
export function describeField(path: string): string {
  const fixed: Record<string, string> = {
    name: "Name",
    categoryId: "Category",
    notes: "Notes",
    description: "Description",
    ingredients: "Ingredients & allergens",
    badge: "Badge",
    tags: "Tags",
    tint: "Tint",
    status: "Status",
    sizes: "Sizes",
    groups: "Choice groups",
  };
  if (path in fixed) return fixed[path];
  const [kind, index, field, optionIndex, optionField] = path.split(".");
  const n = Number(index) + 1;
  if (kind === "sizes") return `Size ${n} ${field}`;
  if (kind === "groups" && field === "name") return `Choice group ${n} name`;
  if (kind === "groups" && field === "options" && optionIndex === undefined) return `Choice group ${n} Options`;
  if (kind === "groups" && field === "options" && optionField === "name") return `Choice group ${n} Option ${Number(optionIndex) + 1}`;
  return path;
}
