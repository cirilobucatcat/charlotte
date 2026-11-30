"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { CATALOGUE_TAG } from "@/lib/catalogue";
import { db } from "@/lib/db/client";
import { categories } from "@/lib/db/schema";
import { isStatus } from "@/lib/inventory";
import { getEditableProduct, saveProduct, updateProductStatus } from "@/lib/inventory-data";
import { validateProductForm, type FormErrors, type ProductFormValues } from "@/lib/product-form";

/*
 * Every action here calls requireAdmin() first: a page being closed to the public does not close
 * its actions, which anyone can post to. Each one then refreshes the storefront's cached catalogue
 * (updateTag, so the next visit reads the new data rather than a stale copy) before it answers.
 */

export type StatusResult = { error?: string };

/** Changes one Product's Status from the Inventory list. */
export async function setProductStatus(productId: string, status: string): Promise<StatusResult> {
  await requireAdmin();
  if (!isStatus(status)) return { error: "Choose Available, Sold out or Hidden." };

  try {
    if (!(await updateProductStatus(productId, status))) return { error: "That Product no longer exists." };
  } catch (error) {
    console.error("Saving a Status failed:", error);
    return { error: "The Status could not be saved. Try again." };
  }
  updateTag(CATALOGUE_TAG);
  return {};
}

export type SaveProductResult =
  | { ok: true; /** What was saved, with the IDs new Sizes and Options were given. */ values: ProductFormValues }
  | { ok: false; error?: string; errors?: FormErrors };

/** Validates and saves a whole Product, and answers with it as saved so the form can carry on from there. */
export async function saveProductForm(productId: string, values: ProductFormValues): Promise<SaveProductResult> {
  await requireAdmin();

  try {
    const categoryRows = await db.select({ id: categories.id }).from(categories);
    const checked = validateProductForm(values, { categoryIds: categoryRows.map((c) => c.id) });
    if (!checked.ok) return { ok: false, errors: checked.errors };

    if (!(await saveProduct(productId, checked.input))) return { ok: false, error: "That Product no longer exists." };
    updateTag(CATALOGUE_TAG);

    const saved = await getEditableProduct(productId);
    if (!saved) return { ok: false, error: "That Product no longer exists." };
    return { ok: true, values: saved.values };
  } catch (error) {
    console.error("Saving a Product failed:", error);
    return { ok: false, error: "The Product could not be saved. Nothing was changed. Try again." };
  }
}
