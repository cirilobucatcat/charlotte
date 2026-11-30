"use cache";

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { asc } from "drizzle-orm";
import {
  CATALOGUE_TAG,
  type Catalogue,
  type CatalogueProduct,
  type TagId,
  type TintKey,
} from "./catalogue";
import { db } from "./db/client";
import { categories, choiceGroups, options, productPhotos, products, sizes } from "./db/schema";
import { photoAlt, photoUrl } from "./photos";

/*
 * The storefront's only way to read the catalogue. Every function is cached
 * and tagged `catalogue`, so Inventory can refresh them with one revalidation.
 * Hidden Products and Products in a hidden Category never leave this module.
 *
 * The cache life meets the limits `ensureStatic = "navigation"` puts on cached
 * data: expire >= 5 minutes, stale >= 30 seconds, revalidate > 0.
 */
const LIFE = { stale: 60, revalidate: 300, expire: 86_400 };

async function loadCatalogue(): Promise<Catalogue> {
  // Six small reads, one after another: the result is cached, so speed does not matter here.
  const categoryRows = await db.select().from(categories).orderBy(asc(categories.position));
  const productRows = await db.select().from(products).orderBy(asc(products.position));
  const sizeRows = await db.select().from(sizes).orderBy(asc(sizes.position));
  const groupRows = await db.select().from(choiceGroups).orderBy(asc(choiceGroups.position));
  const optionRows = await db.select().from(options).orderBy(asc(options.position));
  const photoRows = await db.select().from(productPhotos).orderBy(asc(productPhotos.position));
  // Photos are addressed through the Supabase project's URL; without it Products show their artwork.
  const supabaseUrl = process.env.SUPABASE_URL;

  const shown = categoryRows.filter((c) => !c.hidden);
  const summaries = shown.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName }));

  const items: CatalogueProduct[] = [];
  for (const category of summaries) {
    for (const row of productRows.filter((p) => p.categoryId === category.id)) {
      if (row.status === "hidden") continue;
      const rowSizes = sizeRows.filter((s) => s.productId === row.id);
      const rowGroups = groupRows.filter((g) => g.productId === row.id);
      const hasEmptyGroup = rowGroups.some((g) => !optionRows.some((o) => o.choiceGroupId === g.id));
      // Nothing to buy without a Size, and a Choice group without Options cannot be picked from.
      if (rowSizes.length === 0 || hasEmptyGroup) continue;
      items.push({
        slug: row.slug,
        name: row.name,
        notes: row.notes,
        description: row.description,
        ingredients: row.ingredients,
        badge: row.badge,
        tags: row.tags as TagId[],
        tint: row.tint as TintKey,
        status: row.status,
        allowsMessage: row.allowsMessage,
        category,
        photos: supabaseUrl
          ? photoRows
              .filter((photo) => photo.productId === row.id)
              .map((photo) => ({ url: photoUrl(supabaseUrl, photo.path), alt: photoAlt(photo.alt, row.name) }))
          : [],
        sizes: sizeRows
          .filter((s) => s.productId === row.id)
          .map((s) => ({
            id: s.id,
            label: s.label,
            detail: s.detail,
            priceCents: s.priceCents,
            isSample: s.isSamplePrice,
          })),
        choiceGroups: groupRows
          .filter((g) => g.productId === row.id)
          .map((g) => ({
            id: g.id,
            name: g.name,
            options: optionRows
              .filter((o) => o.choiceGroupId === g.id)
              .map((o) => ({ id: o.id, name: o.name, isDefault: o.isDefault })),
          })),
      });
    }
  }
  return { categories: summaries, products: items };
}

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
