import "server-only";
import { and, asc, eq, max } from "drizzle-orm";
import { db } from "./db/client";
import { choiceGroups, options, productPhotos, products, sizes } from "./db/schema";
import { isId } from "./inventory-data";
import { copyName } from "./product-form";
import { uniqueSlug } from "./slug";

/*
 * Inventory's writes that make Products and change their photos. Like lib/inventory-data.ts these
 * are never cached, and every caller has already passed `requireAdmin()`.
 */

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return (e?.code ?? e?.cause?.code) === "23505";
}

/** One more than the last position in a Category: where a new or moved Product goes. */
async function nextPosition(tx: Pick<typeof db, "select">, categoryId: string): Promise<number> {
  const [last] = await tx.select({ value: max(products.position) }).from(products).where(eq(products.categoryId, categoryId));
  return (last?.value ?? -1) + 1;
}

/** Runs `attempt` again when it loses a race for a slug (the unique constraint), a few times. */
async function retryOnSlugClash<T>(attempt: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await attempt();
    } catch (error) {
      if (tries < 4 && isUniqueViolation(error)) continue;
      throw error;
    }
  }
}

/**
 * Makes a Product from a name and a Category. It starts Hidden with no Sizes or Choice groups, at
 * the end of its Category, with a slug made from the name (lib/slug.ts). Two Admins creating the
 * same name at once cannot end up with the same slug: the loser simply takes the next one.
 */
export async function createProduct(input: { name: string; categoryId: string }): Promise<string> {
  return retryOnSlugClash(() =>
    db.transaction(async (tx) => {
      const taken = (await tx.select({ slug: products.slug }).from(products)).map((row) => row.slug);
      const [created] = await tx
        .insert(products)
        .values({
          slug: uniqueSlug(input.name, taken),
          name: input.name,
          categoryId: input.categoryId,
          tint: "strawberry",
          status: "hidden",
          position: await nextPosition(tx, input.categoryId),
        })
        .returning({ id: products.id });
      return created.id;
    }),
  );
}

/**
 * A copy of a saved Product: every field, Size, Choice group and Option (all with new IDs), but no
 * photos. It is named "{name} (copy)", gets its own slug, starts Hidden and goes to the end of its
 * Category. Returns its ID, or null when there is no such Product.
 */
export async function duplicateProduct(id: string): Promise<string | null> {
  if (!isId(id)) return null;
  return retryOnSlugClash(() =>
    db.transaction(async (tx) => {
      const [source] = await tx.select().from(products).where(eq(products.id, id)).limit(1);
      if (!source) return null;

      const name = copyName(source.name);
      const taken = (await tx.select({ slug: products.slug }).from(products)).map((row) => row.slug);
      const [copy] = await tx
        .insert(products)
        .values({
          slug: uniqueSlug(name, taken),
          name,
          categoryId: source.categoryId,
          notes: source.notes,
          description: source.description,
          ingredients: source.ingredients,
          badge: source.badge,
          tags: source.tags,
          tint: source.tint,
          status: "hidden",
          allowsMessage: source.allowsMessage,
          position: await nextPosition(tx, source.categoryId),
        })
        .returning({ id: products.id });

      const sourceSizes = await tx.select().from(sizes).where(eq(sizes.productId, id)).orderBy(asc(sizes.position));
      if (sourceSizes.length > 0) {
        await tx.insert(sizes).values(
          sourceSizes.map((size) => ({
            productId: copy.id,
            label: size.label,
            detail: size.detail,
            priceCents: size.priceCents,
            position: size.position,
            isSamplePrice: size.isSamplePrice,
          })),
        );
      }

      const sourceGroups = await tx.select().from(choiceGroups).where(eq(choiceGroups.productId, id)).orderBy(asc(choiceGroups.position));
      for (const group of sourceGroups) {
        const [newGroup] = await tx
          .insert(choiceGroups)
          .values({ productId: copy.id, name: group.name, position: group.position })
          .returning({ id: choiceGroups.id });
        const groupOptions = await tx.select().from(options).where(eq(options.choiceGroupId, group.id)).orderBy(asc(options.position));
        if (groupOptions.length > 0) {
          await tx.insert(options).values(
            groupOptions.map((option) => ({
              choiceGroupId: newGroup.id,
              name: option.name,
              position: option.position,
              isDefault: option.isDefault,
            })),
          );
        }
      }
      return copy.id;
    }),
  );
}

/** One of a Product's photos with where it is stored, or null when the Product has no such photo. */
export async function getPhoto(productId: string, photoId: string) {
  if (!isId(productId) || !isId(photoId)) return null;
  const [row] = await db
    .select()
    .from(productPhotos)
    .where(and(eq(productPhotos.id, photoId), eq(productPhotos.productId, productId)))
    .limit(1);
  return row ?? null;
}

/**
 * Records an uploaded photo at the end of the Product's list. "full" at the limit, "missing" when
 * there is no such Product. The Product's row is locked meanwhile, so two uploads finishing together
 * cannot both take the last place.
 */
export async function addPhoto(productId: string, path: string, limit: number): Promise<"ok" | "full" | "missing"> {
  if (!isId(productId)) return "missing";
  return db.transaction(async (tx) => {
    const [product] = await tx.select({ id: products.id }).from(products).where(eq(products.id, productId)).for("update").limit(1);
    if (!product) return "missing";
    const existing = await tx.select({ id: productPhotos.id }).from(productPhotos).where(eq(productPhotos.productId, productId));
    if (existing.length >= limit) return "full";
    await tx.insert(productPhotos).values({ productId, path, position: existing.length });
    return "ok";
  });
}

/** Deletes a photo's record and closes the gap in the order. */
export async function deletePhotoRecord(productId: string, photoId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(productPhotos).where(and(eq(productPhotos.id, photoId), eq(productPhotos.productId, productId)));
    const rest = await tx
      .select({ id: productPhotos.id })
      .from(productPhotos)
      .where(eq(productPhotos.productId, productId))
      .orderBy(asc(productPhotos.position));
    for (const [position, photo] of rest.entries()) await tx.update(productPhotos).set({ position }).where(eq(productPhotos.id, photo.id));
  });
}

/** Puts a Product's photos in the given order. False unless `ids` are exactly its photos. */
export async function reorderPhotos(productId: string, ids: string[]): Promise<boolean> {
  if (!isId(productId)) return false;
  return db.transaction(async (tx) => {
    const current = (await tx.select({ id: productPhotos.id }).from(productPhotos).where(eq(productPhotos.productId, productId))).map((p) => p.id);
    if (current.length !== ids.length || new Set(ids).size !== ids.length || !ids.every((id) => current.includes(id))) return false;
    for (const [position, id] of ids.entries()) await tx.update(productPhotos).set({ position }).where(eq(productPhotos.id, id));
    return true;
  });
}

/** Sets a photo's alt text; null goes back to the Product's name. False when the Product has no such photo. */
export async function setPhotoAlt(productId: string, photoId: string, alt: string | null): Promise<boolean> {
  if (!isId(productId) || !isId(photoId)) return false;
  const updated = await db
    .update(productPhotos)
    .set({ alt })
    .where(and(eq(productPhotos.id, photoId), eq(productPhotos.productId, productId)))
    .returning({ id: productPhotos.id });
  return updated.length > 0;
}
