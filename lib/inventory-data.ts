import "server-only";
import { and, asc, eq, inArray, max, notInArray } from "drizzle-orm";
import type { Status } from "./catalogue";
import { db } from "./db/client";
import { hasArtwork } from "./artwork";
import { categories, choiceGroups, options, productPhotos, products, sizes } from "./db/schema";
import { groupInventory, type InventoryCategory } from "./inventory";
import { canLeaveHidden, photoUrl, type PhotoView } from "./photos";
import { priceInputValue, type ProductFormValues, type ProductInput } from "./product-form";

/*
 * Inventory's reads and writes. Unlike lib/catalogue-data.ts these are never cached: Admins must
 * always see what is saved, Hidden Products included. Every caller has already passed
 * `requireAdmin()` (lib/admin.ts); nothing here checks who is asking.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: string) => UUID.test(value);

/** Every Category and every Product, whatever its Status, for the Inventory list. */
export async function getInventory(): Promise<InventoryCategory[]> {
  const categoryRows = await db.select().from(categories).orderBy(asc(categories.position));
  const productRows = await db.select().from(products).orderBy(asc(products.position));
  const sizeRows = await db.select().from(sizes).orderBy(asc(sizes.position));
  const photoRows = await db.select().from(productPhotos).orderBy(asc(productPhotos.position));

  return groupInventory(
    categoryRows,
    productRows.map((p) => {
      const photos = photoRows.filter((photo) => photo.productId === p.id);
      return {
        ...p,
        mainPhotoUrl: photos[0] ? storedPhotoUrl(photos[0].path) : null,
        sizes: sizeRows.filter((s) => s.productId === p.id).map((s) => ({ priceCents: s.priceCents, isSample: s.isSamplePrice })),
      };
    }),
  );
}

/** A stored photo's public address, or null when this server does not know the Supabase project's URL. */
function storedPhotoUrl(path: string): string | null {
  const base = process.env.SUPABASE_URL;
  return base ? photoUrl(base, path) : null;
}

/** A Product's photos in order. */
export async function getPhotoViews(productId: string): Promise<PhotoView[]> {
  const rows = await db.select().from(productPhotos).where(eq(productPhotos.productId, productId)).orderBy(asc(productPhotos.position));
  return rows.map((row) => ({ id: row.id, url: storedPhotoUrl(row.path) ?? "", alt: row.alt ?? "" }));
}

/** Every Category in order, hidden ones included, for choosing where a new Product goes. */
export async function getCategoryOptions(): Promise<{ id: string; name: string; hidden: boolean }[]> {
  const rows = await db.select().from(categories).orderBy(asc(categories.position));
  return rows.map((c) => ({ id: c.id, name: c.name, hidden: c.hidden }));
}

export type CategoryRow = { id: string; name: string; shortName: string | null; hidden: boolean; productCount: number };

/** Every Category in order for the Categories screen, with how many Products it holds (Hidden ones included). */
export async function getCategoryRows(): Promise<CategoryRow[]> {
  const categoryRows = await db.select().from(categories).orderBy(asc(categories.position));
  const productRows = await db.select({ categoryId: products.categoryId }).from(products);
  return categoryRows.map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    hidden: c.hidden,
    productCount: productRows.filter((p) => p.categoryId === c.id).length,
  }));
}

/** The IDs of every Category, for checking the Category a Product is saved into. */
export async function getCategoryIds(): Promise<string[]> {
  return (await db.select({ id: categories.id }).from(categories)).map((c) => c.id);
}

/** What decides whether a Product may leave Hidden: its photos and its built-in artwork. */
export async function getImageState(id: string): Promise<{ slug: string; status: Status; canLeaveHidden: boolean } | null> {
  if (!isId(id)) return null;
  const [product] = await db.select({ slug: products.slug, status: products.status }).from(products).where(eq(products.id, id)).limit(1);
  if (!product) return null;
  const photos = await db.select({ id: productPhotos.id }).from(productPhotos).where(eq(productPhotos.productId, id));
  return {
    slug: product.slug,
    status: product.status,
    canLeaveHidden: canLeaveHidden({ photoCount: photos.length, hasArtwork: hasArtwork(product.slug) }),
  };
}

/**
 * Sets a Product's Status. "missing" when there is no such Product; "no-image" when it has neither
 * a photo nor built-in artwork and so has to stay Hidden.
 */
export async function updateProductStatus(id: string, status: Status): Promise<"ok" | "missing" | "no-image"> {
  const state = await getImageState(id);
  if (!state) return "missing";
  if (status !== "hidden" && !state.canLeaveHidden) return "no-image";
  await db.update(products).set({ status }).where(eq(products.id, id));
  return "ok";
}

export type EditableProduct = {
  id: string;
  slug: string;
  values: ProductFormValues;
  categories: { id: string; name: string; hidden: boolean }[];
  photos: PhotoView[];
  /** Whether it has artwork of its own in code, so it can be shown without a photo. */
  hasArtwork: boolean;
};

/** A Product with everything its edit form holds, or null when there is no such Product. */
export async function getEditableProduct(id: string): Promise<EditableProduct | null> {
  if (!isId(id)) return null;
  const [product] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!product) return null;

  const categoryRows = await db.select().from(categories).orderBy(asc(categories.position));
  const sizeRows = await db.select().from(sizes).where(eq(sizes.productId, id)).orderBy(asc(sizes.position));
  const groupRows = await db.select().from(choiceGroups).where(eq(choiceGroups.productId, id)).orderBy(asc(choiceGroups.position));
  const optionRows = groupRows.length
    ? await db
        .select()
        .from(options)
        .where(inArray(options.choiceGroupId, groupRows.map((g) => g.id)))
        .orderBy(asc(options.position))
    : [];

  return {
    id: product.id,
    slug: product.slug,
    photos: await getPhotoViews(id),
    hasArtwork: hasArtwork(product.slug),
    categories: categoryRows.map((c) => ({ id: c.id, name: c.name, hidden: c.hidden })),
    values: {
      name: product.name,
      categoryId: product.categoryId,
      notes: product.notes,
      description: product.description,
      ingredients: product.ingredients,
      badge: product.badge ?? "",
      tags: product.tags,
      tint: product.tint,
      status: product.status,
      allowsMessage: product.allowsMessage,
      sizes: sizeRows.map((s) => ({
        key: s.id,
        id: s.id,
        label: s.label,
        detail: s.detail,
        price: priceInputValue(s.priceCents),
        isSample: s.isSamplePrice,
      })),
      groups: groupRows.map((g) => ({
        key: g.id,
        id: g.id,
        name: g.name,
        options: optionRows
          .filter((o) => o.choiceGroupId === g.id)
          .map((o) => ({ key: o.id, id: o.id, name: o.name, isDefault: o.isDefault })),
      })),
    },
  };
}

/**
 * Saves a whole Product in one transaction: the last save wins. Sizes, Choice groups and Options
 * that arrive with an ID of this Product keep it (so Bag lines survive renames); the rest are new;
 * ones no longer in the form are removed (their Bag lines become Unavailable Bag lines).
 * Returns false when there is no such Product.
 */
export async function saveProduct(id: string, input: ProductInput): Promise<boolean> {
  if (!isId(id)) return false;

  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(products).where(eq(products.id, id)).limit(1);
    if (!current) return false;

    // A Product moved to another Category goes to the end of it.
    let position = current.position;
    if (input.categoryId !== current.categoryId) {
      const [last] = await tx
        .select({ value: max(products.position) })
        .from(products)
        .where(eq(products.categoryId, input.categoryId));
      position = (last?.value ?? -1) + 1;
    }

    await tx
      .update(products)
      .set({
        name: input.name,
        categoryId: input.categoryId,
        notes: input.notes,
        description: input.description,
        ingredients: input.ingredients,
        badge: input.badge,
        tags: input.tags,
        tint: input.tint,
        status: input.status,
        allowsMessage: input.allowsMessage,
        position,
      })
      .where(eq(products.id, id));

    // Sizes. An ID that is not one of this Product's own is treated as new, never trusted.
    const sizeRows = await tx.select({ id: sizes.id }).from(sizes).where(eq(sizes.productId, id));
    const ownSizes = new Set(sizeRows.map((s) => s.id));
    const keptSizes = input.sizes.flatMap((s) => (s.id && ownSizes.has(s.id) ? [s.id] : []));
    if (keptSizes.length > 0) await tx.delete(sizes).where(and(eq(sizes.productId, id), notInArray(sizes.id, keptSizes)));
    else await tx.delete(sizes).where(eq(sizes.productId, id));
    for (const [index, size] of input.sizes.entries()) {
      const values = {
        label: size.label,
        detail: size.detail,
        priceCents: size.priceCents,
        isSamplePrice: size.isSample,
        position: index,
      };
      if (size.id && ownSizes.has(size.id)) await tx.update(sizes).set(values).where(eq(sizes.id, size.id));
      else await tx.insert(sizes).values({ ...values, productId: id });
    }

    // Choice groups, then the Options of each (Options go with a removed group).
    const groupIds = (await tx.select({ id: choiceGroups.id }).from(choiceGroups).where(eq(choiceGroups.productId, id))).map(
      (g) => g.id,
    );
    const ownGroups = new Set(groupIds);
    const ownOptions = new Map<string, Set<string>>();
    if (groupIds.length > 0) {
      const rows = await tx
        .select({ id: options.id, groupId: options.choiceGroupId })
        .from(options)
        .where(inArray(options.choiceGroupId, groupIds));
      for (const row of rows) ownOptions.set(row.groupId, (ownOptions.get(row.groupId) ?? new Set()).add(row.id));
    }

    const keptGroups = input.groups.flatMap((g) => (g.id && ownGroups.has(g.id) ? [g.id] : []));
    if (keptGroups.length > 0) {
      await tx.delete(choiceGroups).where(and(eq(choiceGroups.productId, id), notInArray(choiceGroups.id, keptGroups)));
    } else {
      await tx.delete(choiceGroups).where(eq(choiceGroups.productId, id));
    }

    for (const [groupIndex, group] of input.groups.entries()) {
      let groupId: string;
      if (group.id && ownGroups.has(group.id)) {
        groupId = group.id;
        await tx.update(choiceGroups).set({ name: group.name, position: groupIndex }).where(eq(choiceGroups.id, groupId));
      } else {
        [{ id: groupId }] = await tx
          .insert(choiceGroups)
          .values({ productId: id, name: group.name, position: groupIndex })
          .returning({ id: choiceGroups.id });
      }

      const own = ownOptions.get(groupId) ?? new Set<string>();
      const keptOptions = group.options.flatMap((o) => (o.id && own.has(o.id) ? [o.id] : []));
      if (keptOptions.length > 0) {
        await tx.delete(options).where(and(eq(options.choiceGroupId, groupId), notInArray(options.id, keptOptions)));
      } else {
        await tx.delete(options).where(eq(options.choiceGroupId, groupId));
      }
      for (const [optionIndex, option] of group.options.entries()) {
        const values = { name: option.name, isDefault: option.isDefault, position: optionIndex };
        if (option.id && own.has(option.id)) await tx.update(options).set(values).where(eq(options.id, option.id));
        else await tx.insert(options).values({ ...values, choiceGroupId: groupId });
      }
    }
    return true;
  });
}
