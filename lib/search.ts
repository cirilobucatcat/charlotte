/*
 * Search, for the shop and for Inventory's Products list. Pure, so it is safe in client components
 * and covered by unit tests. The shop's entries are made on the server from the visible catalogue
 * only (lib/catalogue-data.ts), so a Hidden Product never reaches the browser.
 */

import { TAG_LABELS, type CatalogueProduct } from "./catalogue";
import { fold } from "./slug";

/** What the shop's search knows about one Product. */
export type SearchEntry = {
  slug: string;
  name: string;
  notes: string;
  ingredients: string;
  category: { name: string; shortName: string | null };
  tags: CatalogueProduct["tags"];
  soldOut: boolean;
  tint: string;
  /** The main photo, or null for the built-in artwork. */
  image: string | null;
};

export function toSearchEntry(product: CatalogueProduct): SearchEntry {
  return {
    slug: product.slug,
    name: product.name,
    notes: product.notes,
    ingredients: product.ingredients,
    category: { name: product.category.name, shortName: product.category.shortName },
    tags: product.tags,
    soldOut: product.status === "sold-out",
    tint: product.tint,
    image: product.photos[0]?.url ?? null,
  };
}

const wordsOf = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Whether every word of the query starts some word of the text. A query with no word matches nothing. */
export function matchesQuery(text: string, query: string): boolean {
  const wanted = wordsOf(query);
  const words = wordsOf(text);
  return wanted.length > 0 && wanted.every((w) => words.some((word) => word.startsWith(w)));
}

/** The Products matching by name, ingredients (with Notes), Category or Tag: name matches first. */
export function searchProducts(entries: readonly SearchEntry[], query: string): SearchEntry[] {
  const matches = entries.filter((e) =>
    matchesQuery(
      [e.name, e.notes, e.ingredients, e.category.name, e.category.shortName ?? "", ...e.tags.map((t) => TAG_LABELS[t] ?? "")].join(" "),
      query,
    ),
  );
  const byName = matches.filter((e) => matchesQuery(e.name, query));
  return [...byName, ...matches.filter((e) => !byName.includes(e))];
}
