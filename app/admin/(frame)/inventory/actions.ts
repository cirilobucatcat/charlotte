"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { hasArtwork } from "@/lib/artwork";
import { CATALOGUE_TAG } from "@/lib/catalogue";
import { isStatus } from "@/lib/inventory";
import {
  getCategoryIds,
  getEditableProduct,
  getImageState,
  getPhotoViews,
  saveProduct,
  updateProductStatus,
} from "@/lib/inventory-data";
import {
  addPhoto,
  createProduct,
  deletePhotoRecord,
  duplicateProduct,
  getPhoto,
  moveProduct,
  reorderPhotos,
  setPhotoAlt,
} from "@/lib/inventory-writes";
import { createUploadTarget, photoIsStored, removeStoredPhotos } from "@/lib/photo-storage";
import {
  FULL_MESSAGE,
  MAX_PHOTOS,
  NO_IMAGE_MESSAGE,
  canLeaveHidden,
  isPhotoPathOf,
  type PhotoView,
  photoPath,
  validatePhotoFile,
} from "@/lib/photos";
import {
  moveItem,
  validateNewProduct,
  validateProductForm,
  type FormErrors,
  type ProductFormValues,
} from "@/lib/product-form";

/*
 * Every action here calls requireAdmin() first: a page being closed to the public does not close
 * its actions, which anyone can post to. Each one that changes what the shop shows then refreshes
 * the storefront's cached catalogue (updateTag, so the next visit reads the new data rather than a
 * stale copy) before it answers.
 */

export type StatusResult = { error?: string };

/** Changes one Product's Status from the Inventory list. */
export async function setProductStatus(productId: string, status: string): Promise<StatusResult> {
  await requireAdmin();
  if (!isStatus(status)) return { error: "Choose Available, Sold out or Hidden." };

  try {
    const result = await updateProductStatus(productId, status);
    if (result === "missing") return { error: "That Product no longer exists." };
    if (result === "no-image") return { error: NO_IMAGE_MESSAGE };
  } catch (error) {
    console.error("Saving a Status failed:", error);
    return { error: "The Status could not be saved. Try again." };
  }
  updateTag(CATALOGUE_TAG);
  return {};
}

/** Moves a Product a place up or down within its Category; the shop's grid follows. */
export async function moveProductAction(productId: string, direction: string): Promise<StatusResult> {
  await requireAdmin();
  if (direction !== "up" && direction !== "down") return { error: "Choose up or down." };
  try {
    if (!(await moveProduct(productId, direction))) return { error: "That Product no longer exists." };
  } catch (error) {
    console.error("Moving a Product failed:", error);
    return { error: "The Product could not be moved. Try again." };
  }
  updateTag(CATALOGUE_TAG);
  refresh();
  return {};
}

export type SaveProductResult =
  | { ok: true; /** What was saved, with the IDs new Sizes and Options were given. */ values: ProductFormValues }
  | { ok: false; error?: string; errors?: FormErrors };

/** Validates and saves a whole Product, and answers with it as saved so the form can carry on from there. */
export async function saveProductForm(productId: string, values: ProductFormValues): Promise<SaveProductResult> {
  await requireAdmin();

  try {
    const state = await getImageState(productId);
    if (!state) return { ok: false, error: "That Product no longer exists." };

    const checked = validateProductForm(values, {
      categoryIds: await getCategoryIds(),
      canLeaveHidden: state.canLeaveHidden,
    });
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

/* New Products and Duplicate */

export type NewProductState = {
  errors?: FormErrors;
  error?: string;
  /** What was sent, so the form keeps it. */
  values?: { name: string; categoryId: string };
};

/** "New Product": a name and a Category. The Product starts Hidden, and its edit form opens. */
export async function createProductAction(_previous: NewProductState, formData: FormData): Promise<NewProductState> {
  await requireAdmin();
  const values = { name: String(formData.get("name") ?? ""), categoryId: String(formData.get("categoryId") ?? "") };

  let id: string;
  try {
    const checked = validateNewProduct(values, await getCategoryIds());
    if (!checked.ok) return { errors: checked.errors, values };
    id = await createProduct(checked.input);
  } catch (error) {
    console.error("Creating a Product failed:", error);
    return { error: "The Product could not be created. Nothing was changed. Try again.", values };
  }
  // A new Product is Hidden, so the shop has nothing to refresh yet.
  redirect(`${INVENTORY_PATH}/${id}`);
}

/** "Duplicate" on the edit page: copies the saved Product (not its photos) and opens the copy. */
export async function duplicateProductAction(productId: string): Promise<void> {
  await requireAdmin();
  const id = await duplicateProduct(productId);
  redirect(id ? `${INVENTORY_PATH}/${id}` : INVENTORY_PATH);
}

/* Photos. Each answers with the Product's photos as they now stand. */

export type PhotosResult = { ok: true; photos: PhotoView[] } | { ok: false; error: string };

const photosFailed = "The photos could not be changed. Check your connection and try again.";

async function refreshedPhotos(productId: string): Promise<PhotosResult> {
  updateTag(CATALOGUE_TAG);
  return { ok: true, photos: await getPhotoViews(productId) };
}

export type UploadTargetResult =
  | { ok: true; path: string; signedUrl: string; publicKey: string }
  | { ok: false; error: string };

/**
 * Step 1 of adding a photo: checks the file's type and size and the room left, and gives back a
 * one-time address the browser uploads the file to directly (the file never passes through here).
 */
export async function requestPhotoUpload(productId: string, file: { type: string; size: number }): Promise<UploadTargetResult> {
  await requireAdmin();
  const problem = validatePhotoFile(file);
  if (problem) return { ok: false, error: problem };

  try {
    if (!(await getImageState(productId))) return { ok: false, error: "That Product no longer exists." };
    if ((await getPhotoViews(productId)).length >= MAX_PHOTOS) {
      return { ok: false, error: FULL_MESSAGE };
    }
    const path = photoPath(productId, crypto.randomUUID(), file.type);
    return { ok: true, path, ...(await createUploadTarget(path)) };
  } catch (error) {
    console.error("Preparing a photo upload failed:", error);
    return { ok: false, error: "The photo could not be uploaded. Try again." };
  }
}

/** Step 2: the browser has uploaded the file; add it to the Product's photos (last place). */
export async function addUploadedPhoto(productId: string, path: string): Promise<PhotosResult> {
  await requireAdmin();
  if (!isPhotoPathOf(productId, path)) return { ok: false, error: "That photo does not belong to this Product." };

  try {
    if (!(await photoIsStored(path))) return { ok: false, error: "The photo did not finish uploading. Try again." };
    const result = await addPhoto(productId, path, MAX_PHOTOS);
    if (result !== "ok") {
      // Nothing will ever point at the file, so do not keep it.
      await removeStoredPhotos([path]).catch(() => {});
      return {
        ok: false,
        error: result === "full" ? FULL_MESSAGE : "That Product no longer exists.",
      };
    }
    return await refreshedPhotos(productId);
  } catch (error) {
    console.error("Adding a photo failed:", error);
    return { ok: false, error: photosFailed };
  }
}

/** Removes a photo and deletes its stored file. A shown Product keeps its last photo (it would have no image). */
export async function removePhoto(productId: string, photoId: string): Promise<PhotosResult> {
  await requireAdmin();
  try {
    const photo = await getPhoto(productId, photoId);
    const state = await getImageState(productId);
    if (!photo || !state) return { ok: false, error: "That photo no longer exists." };

    const remaining = (await getPhotoViews(productId)).length - 1;
    if (state.status !== "hidden" && !canLeaveHidden({ photoCount: remaining, hasArtwork: hasArtwork(state.slug) })) {
      return { ok: false, error: "This is the only photo. Set the Product to Hidden and save before removing it." };
    }

    // The file first: if Storage refuses, the photo stays listed rather than pointing at nothing.
    await removeStoredPhotos([photo.path]);
    await deletePhotoRecord(productId, photoId);
    return await refreshedPhotos(productId);
  } catch (error) {
    console.error("Removing a photo failed:", error);
    return { ok: false, error: photosFailed };
  }
}

/** Moves a photo one place earlier or later. The first photo is the main image. */
export async function movePhoto(productId: string, photoId: string, direction: "earlier" | "later"): Promise<PhotosResult> {
  await requireAdmin();
  try {
    const ids = (await getPhotoViews(productId)).map((p) => p.id);
    const from = ids.indexOf(photoId);
    if (from === -1) return { ok: false, error: "That photo no longer exists." };
    const moved = moveItem(ids, from, direction === "earlier" ? from - 1 : from + 1);
    if (!(await reorderPhotos(productId, moved))) return { ok: false, error: photosFailed };
    return await refreshedPhotos(productId);
  } catch (error) {
    console.error("Moving a photo failed:", error);
    return { ok: false, error: photosFailed };
  }
}

const MAX_ALT = 200;

/** Sets a photo's alt text. Empty goes back to the Product's name. */
export async function savePhotoAlt(productId: string, photoId: string, alt: string): Promise<PhotosResult> {
  await requireAdmin();
  const text = alt.trim().replace(/\s+/g, " ");
  if (text.length > MAX_ALT) return { ok: false, error: `Use ${MAX_ALT} characters or fewer.` };

  try {
    if (!(await setPhotoAlt(productId, photoId, text || null))) return { ok: false, error: "That photo no longer exists." };
    return await refreshedPhotos(productId);
  } catch (error) {
    console.error("Saving alt text failed:", error);
    return { ok: false, error: photosFailed };
  }
}
