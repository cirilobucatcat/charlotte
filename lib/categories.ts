/*
 * The Categories screen's pure logic: what the create and rename form accepts. No database and no
 * React, so the form (which validates before sending) and the server action (which never trusts
 * the form) share it, and Vitest covers it.
 */

import { moveItem } from "./product-form";

export const MAX_CATEGORY_NAME = 80;
export const MAX_CATEGORY_SHORT_NAME = 30;

/** One Category as the Categories screen lists it, with how many Products it holds (Hidden ones included). */
export type CategoryListItem = { id: string; name: string; shortName: string | null; hidden: boolean; productCount: number };

/** What the form holds: both names as typed. */
export type CategoryFormValues = { name: string; shortName: string };

/** The same once valid: trimmed, with an empty short name as null (the filter then uses the name). */
export type CategoryInput = { name: string; shortName: string | null };

export type CategoryValidation =
  | { ok: true; input: CategoryInput }
  | { ok: false; errors: Partial<Record<keyof CategoryFormValues, string>> };

const tooLong = (limit: number) => `Use ${limit} characters or fewer.`;

export function validateCategoryForm(values: CategoryFormValues): CategoryValidation {
  const errors: Partial<Record<keyof CategoryFormValues, string>> = {};
  const name = values.name.trim();
  const shortName = values.shortName.trim();

  if (!name) errors.name = "Enter a name.";
  else if (name.length > MAX_CATEGORY_NAME) errors.name = tooLong(MAX_CATEGORY_NAME);
  if (shortName.length > MAX_CATEGORY_SHORT_NAME) errors.shortName = tooLong(MAX_CATEGORY_SHORT_NAME);

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, input: { name, shortName: shortName || null } };
}

/**
 * Why a Category cannot be deleted, or null when it can: only an empty one can (ADR-0002), and
 * Hidden Products count, because Bag lines and future orders may still refer to them.
 */
export function deleteBlocker(productCount: number): string | null {
  if (productCount === 0) return null;
  const [noun, pronoun] = productCount === 1 ? ["Product", "it"] : ["Products", "them"];
  return `It has ${productCount} ${noun}, Hidden ones included. Move ${pronoun} to another Category first.`;
}

/**
 * The IDs with one moved a place up or down. Unchanged at either end or when the ID is not in the
 * list. Categories and Products both use it: the server applies it to the order it reads from the
 * database, so a stale page can never write back an old order.
 */
export function moveId(ids: readonly string[], id: string, direction: "up" | "down"): string[] {
  const from = ids.indexOf(id);
  return moveItem(ids, from, direction === "up" ? from - 1 : from + 1);
}
