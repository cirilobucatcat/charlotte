"use server";

import { refresh, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { CATALOGUE_TAG } from "@/lib/catalogue";
import { deleteBlocker, validateCategoryForm, type CategoryFormValues } from "@/lib/categories";
import { getCategoryRows } from "@/lib/inventory-data";
import {
  createCategory,
  deleteCategory,
  moveCategory,
  setCategoryHidden,
  updateCategory,
} from "@/lib/inventory-writes";

/*
 * Every action here calls requireAdmin() first (a closed page does not close its actions), and
 * each one that changes anything refreshes the storefront's cached catalogue (updateTag) and the
 * Admin's own page (refresh) before it answers.
 */

function changed() {
  updateTag(CATALOGUE_TAG);
  refresh();
}

export type CategoryFormState = {
  errors?: { name?: string; shortName?: string };
  error?: string;
  /** What was sent, so the form keeps it when something is wrong. */
  values?: CategoryFormValues;
  /** Set when the change was saved: the confirmation line. */
  saved?: string;
};

const readValues = (formData: FormData): CategoryFormValues => ({
  name: String(formData.get("name") ?? ""),
  shortName: String(formData.get("shortName") ?? ""),
});

/** "New Category": a name and an optional short name for the filter. It goes last, and starts shown. */
export async function createCategoryAction(_previous: CategoryFormState, formData: FormData): Promise<CategoryFormState> {
  await requireAdmin();
  const values = readValues(formData);
  const checked = validateCategoryForm(values);
  if (!checked.ok) return { errors: checked.errors, values };

  try {
    await createCategory(checked.input);
  } catch (error) {
    console.error("Creating a Category failed:", error);
    return { error: "The Category could not be added. Nothing was changed. Try again.", values };
  }
  changed();
  return { saved: `${checked.input.name} added.` };
}

/** Renames a Category: either name. The Category's ID comes from the form's hidden `id` field. */
export async function renameCategoryAction(_previous: CategoryFormState, formData: FormData): Promise<CategoryFormState> {
  await requireAdmin();
  const values = readValues(formData);
  const checked = validateCategoryForm(values);
  if (!checked.ok) return { errors: checked.errors, values };

  try {
    if (!(await updateCategory(String(formData.get("id") ?? ""), checked.input))) {
      return { error: "That Category no longer exists.", values };
    }
  } catch (error) {
    console.error("Renaming a Category failed:", error);
    return { error: "The Category could not be saved. Nothing was changed. Try again.", values };
  }
  changed();
  return { saved: `${checked.input.name} saved.` };
}

export type CategoryActionResult = { error?: string };

/** Hides or shows a Category. Hiding it hides its Products on the shop without changing their own Status. */
export async function setCategoryHiddenAction(id: string, hidden: boolean): Promise<CategoryActionResult> {
  await requireAdmin();
  try {
    if (!(await setCategoryHidden(id, hidden))) return { error: "That Category no longer exists." };
  } catch (error) {
    console.error("Hiding or showing a Category failed:", error);
    return { error: "The Category could not be changed. Try again." };
  }
  changed();
  return {};
}

/** Moves a Category a place up or down; the shop's filters and grid follow. */
export async function moveCategoryAction(id: string, direction: string): Promise<CategoryActionResult> {
  await requireAdmin();
  if (direction !== "up" && direction !== "down") return { error: "Choose up or down." };
  try {
    if (!(await moveCategory(id, direction))) return { error: "That Category no longer exists." };
  } catch (error) {
    console.error("Moving a Category failed:", error);
    return { error: "The Category could not be moved. Try again." };
  }
  changed();
  return {};
}

/** Deletes a Category, only when no Product belongs to it. The count is checked here, not trusted from the page. */
export async function deleteCategoryAction(id: string): Promise<CategoryActionResult> {
  await requireAdmin();
  try {
    const category = (await getCategoryRows()).find((c) => c.id === id);
    if (!category) return { error: "That Category no longer exists." };
    const blocker = deleteBlocker(category.productCount);
    if (blocker) return { error: blocker };

    const result = await deleteCategory(id);
    if (result === "missing") return { error: "That Category no longer exists." };
    if (result === "not-empty") return { error: "A Product was just added to it, so it cannot be deleted." };
  } catch (error) {
    console.error("Deleting a Category failed:", error);
    return { error: "The Category could not be deleted. Try again." };
  }
  changed();
  return {};
}
