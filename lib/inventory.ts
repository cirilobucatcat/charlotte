/*
 * What the Inventory list shows, and the pure logic behind it. No database and no React, so it is
 * covered by unit tests and safe in client components.
 */

import { STATUSES, type Status } from "./catalogue";
import { matchesQuery } from "./search";

export const STATUS_LABELS: Record<Status, string> = {
  available: "Available",
  "sold-out": "Sold out",
  hidden: "Hidden",
};

export const isStatus = (value: unknown): value is Status =>
  typeof value === "string" && (STATUSES as readonly string[]).includes(value);

/** The cheapest Size. On a tie the first by position wins, so the note on the list stays stable. */
export function lowestSize<T extends { priceCents: number }>(sizes: readonly T[]): T | null {
  let lowest: T | null = null;
  for (const size of sizes) if (!lowest || size.priceCents < lowest.priceCents) lowest = size;
  return lowest;
}

/** One Product as the Inventory list shows it. */
export type InventoryProduct = {
  id: string;
  slug: string;
  name: string;
  status: Status;
  tint: string;
  /** How many Sizes it has: with one the price is shown as is, with more as "from". */
  sizeCount: number;
  /** The lowest Size price, or null when the Product has no Size yet. */
  fromPriceCents: number | null;
  /** Whether that lowest price is still a Sample price. */
  fromIsSample: boolean;
  /** The main photo's address, or null when it has none (it then shows its built-in artwork). */
  photoUrl: string | null;
};

export type InventoryCategory = {
  id: string;
  name: string;
  hidden: boolean;
  products: InventoryProduct[];
};

/** Every Category (hidden ones too) in position order, each with its Products in position order. */
export function groupInventory(
  categories: readonly { id: string; name: string; hidden: boolean; position: number }[],
  products: readonly {
    id: string;
    slug: string;
    name: string;
    status: Status;
    tint: string;
    categoryId: string;
    position: number;
    sizes: readonly { priceCents: number; isSample: boolean }[];
    mainPhotoUrl: string | null;
  }[],
): InventoryCategory[] {
  return [...categories]
    .sort((a, b) => a.position - b.position)
    .map((category) => ({
      id: category.id,
      name: category.name,
      hidden: category.hidden,
      products: products
        .filter((p) => p.categoryId === category.id)
        .sort((a, b) => a.position - b.position)
        .map((p) => {
          const lowest = lowestSize(p.sizes);
          return {
            id: p.id,
            slug: p.slug,
            name: p.name,
            status: p.status,
            tint: p.tint,
            sizeCount: p.sizes.length,
            fromPriceCents: lowest?.priceCents ?? null,
            fromIsSample: lowest?.isSample ?? false,
            photoUrl: p.mainPhotoUrl,
          };
        }),
    }));
}

/** The Categories with only the Products whose name matches; an empty search keeps everything. */
export function filterInventory(categories: InventoryCategory[], query: string): InventoryCategory[] {
  if (!query.trim()) return categories;
  return categories
    .map((category) => ({ ...category, products: category.products.filter((p) => matchesQuery(p.name, query)) }))
    .filter((category) => category.products.length > 0);
}
