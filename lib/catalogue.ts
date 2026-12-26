/*
 * Catalogue types and the pure logic around them. Nothing here touches the
 * database, so client components may import it. The data itself comes from
 * `lib/catalogue-data.ts` (server only) and reaches client components as props.
 */

import type { BagProduct } from "./bag";

/** Cache tag on everything read from the catalogue; revalidate it after changing data. */
export const CATALOGUE_TAG = "catalogue";

export const STATUSES = ["available", "sold-out", "hidden"] as const;
export type Status = (typeof STATUSES)[number];

/** Tints are stored as keys; the hex values live here, in code. */
export const TINTS = {
  strawberry: "#FBE6F2",
  chocolate: "#F1E4E9",
  lemon: "#F8F0E1",
  pistachio: "#EEF0E6",
} as const;
export type TintKey = keyof typeof TINTS;

export function tintColor(key: string) {
  return key in TINTS ? TINTS[key as TintKey] : TINTS.strawberry;
}

/** Tags are a fixed list. Only some of them have a filter on the collection. */
export const TAGS = ["birthdays", "weddings", "eggless", "gift-boxes"] as const;
export type TagId = (typeof TAGS)[number];
export const TAG_LABELS: Record<TagId, string> = {
  birthdays: "Birthdays",
  weddings: "Weddings",
  eggless: "Eggless",
  "gift-boxes": "Gift boxes",
};

export type CategorySummary = { id: string; name: string; shortName: string | null };

export type CatalogueSize = {
  id: string;
  label: string;
  detail: string;
  priceCents: number;
  isSample: boolean;
};

export type CatalogueOption = { id: string; name: string; isDefault: boolean };

export type CatalogueChoiceGroup = { id: string; name: string; options: CatalogueOption[] };

/** One of a Product's photos, ready to show: its public address and its alt text (the Product's name unless overridden). */
export type CataloguePhoto = { url: string; alt: string };

/** A Product the storefront may show: never Hidden, never in a hidden Category. */
export type CatalogueProduct = {
  slug: string;
  name: string;
  notes: string;
  description: string;
  ingredients: string;
  badge: string | null;
  tags: TagId[];
  tint: TintKey;
  /** "available" or "sold-out"; Hidden Products are not part of the storefront catalogue. */
  status: Exclude<Status, "hidden">;
  allowsMessage: boolean;
  category: CategorySummary;
  /** In order; the first is the main image. Empty means the Product shows its built-in artwork. */
  photos: CataloguePhoto[];
  /** In position order: the first is the default. */
  sizes: CatalogueSize[];
  choiceGroups: CatalogueChoiceGroup[];
};

export type Catalogue = {
  /** Shown Categories in position order. */
  categories: CategorySummary[];
  /** Visible Products: by Category position, then Product position. */
  products: CatalogueProduct[];
};

/** "From" means the lowest Size price. */
export function fromPriceCents(sizes: readonly { priceCents: number }[]) {
  return Math.min(...sizes.map((s) => s.priceCents));
}

/** The Option each Choice group starts on: its default, or else its first. */
export function defaultOptions(groups: readonly CatalogueChoiceGroup[]): Record<string, string> {
  return Object.fromEntries(
    groups.map((g) => [g.id, (g.options.find((o) => o.isDefault) ?? g.options[0]).id]),
  );
}

export type Filter = { id: string; label: string; show: "both" | "desktop" | "mobile" };

const CATEGORY_FILTER = "category:";

/** Tag filters: Eggless on desktop; Weddings and Gift boxes on the mobile tab row. */
const tagFilters: (Filter & { id: TagId })[] = [
  { id: "eggless", label: "Eggless", show: "desktop" },
  { id: "weddings", label: "Weddings", show: "mobile" },
  { id: "gift-boxes", label: "Gift boxes", show: "mobile" },
];

/** All, then the shown Categories by short name (or name), then the Tag filters. */
export function buildFilters(categories: readonly CategorySummary[]): Filter[] {
  return [
    { id: "all", label: "All", show: "both" },
    ...categories.map((c) => ({
      id: `${CATEGORY_FILTER}${c.id}`,
      label: c.shortName ?? c.name,
      show: "both" as const,
    })),
    ...tagFilters,
  ];
}

export function matchesFilter(id: string, product: { categoryId: string; tags: readonly string[] }) {
  if (id === "all") return true;
  if (id.startsWith(CATEGORY_FILTER)) return product.categoryId === id.slice(CATEGORY_FILTER.length);
  return product.tags.includes(id);
}

/** "You may also love": up to `limit` other Products, the same Category first. */
export function relatedProducts(products: readonly CatalogueProduct[], slug: string, limit = 4) {
  const current = products.find((p) => p.slug === slug);
  const others = products.filter((p) => p.slug !== slug);
  const sameCategory = others.filter((p) => p.category.id === current?.category.id);
  const rest = others.filter((p) => p.category.id !== current?.category.id);
  return [...sameCategory, ...rest].slice(0, limit);
}

/** The slice of a Product the Bag page needs to match and price Bag lines. */
export function toBagProduct(product: CatalogueProduct): BagProduct {
  return {
    slug: product.slug,
    name: product.name,
    soldOut: product.status === "sold-out",
    allowsMessage: product.allowsMessage,
    sizes: product.sizes.map(({ id, label, detail, priceCents }) => ({ id, label, detail, priceCents })),
    choiceGroups: product.choiceGroups.map((g) => ({
      id: g.id,
      name: g.name,
      options: g.options.map(({ id, name }) => ({ id, name })),
    })),
  };
}
