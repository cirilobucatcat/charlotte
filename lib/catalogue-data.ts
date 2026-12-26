"use cache";

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CATALOGUE_TAG, type Catalogue, type CatalogueProduct } from "./catalogue";
import { loadCatalogue } from "./catalogue-read";

/*
 * The storefront's only way to read the catalogue. Every function is cached
 * and tagged `catalogue`, so Inventory can refresh them with one revalidation.
 * Hidden Products and Products in a hidden Category never leave it (lib/catalogue-read.ts).
 *
 * The cache life meets the limits `ensureStatic = "navigation"` puts on cached
 * data: expire >= 5 minutes, stale >= 30 seconds, revalidate > 0.
 */
const LIFE = { stale: 60, revalidate: 300, expire: 86_400 };

/** Shown Categories and visible Products, in display order. */
export async function getCatalogue(): Promise<Catalogue> {
  cacheLife(LIFE);
  cacheTag(CATALOGUE_TAG);
  return loadCatalogue();
}

/** One visible Product, or null when it is missing, Hidden or in a hidden Category. */
export async function getProduct(slug: string): Promise<CatalogueProduct | null> {
  cacheLife(LIFE);
  cacheTag(CATALOGUE_TAG);
  const { products: visible } = await getCatalogue();
  return visible.find((p) => p.slug === slug) ?? null;
}

/** The slugs of every visible Product, for `generateStaticParams`. */
export async function getVisibleSlugs(): Promise<string[]> {
  cacheLife(LIFE);
  cacheTag(CATALOGUE_TAG);
  const { products: visible } = await getCatalogue();
  return visible.map((p) => p.slug);
}
