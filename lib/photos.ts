/*
 * Product photos: what is accepted, where it is stored, and the rule that a Product needs an image
 * before it can be shown. Pure functions, no database and no React, so the form, the server and
 * the unit tests all share them.
 */

export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** The Supabase Storage bucket (public read), created by a migration with the same limits. */
export const PHOTO_BUCKET = "product-photos";

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const PHOTO_TYPES = Object.keys(EXTENSIONS);

/** Why a file cannot be a photo, or null when it can. */
export function validatePhotoFile(file: { type: string; size: number }): string | null {
  if (!(file.type in EXTENSIONS)) return "Use a JPEG, PNG or WebP photo.";
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_PHOTO_BYTES) return "Use a photo of 5 MB or less.";
  return null;
}

/** Where a photo is stored in the bucket: under its Product's own folder. */
export function photoPath(productId: string, photoId: string, type: string): string {
  return `${productId}/${photoId}.${EXTENSIONS[type]}`;
}

/** Whether `path` is a path `photoPath` could have made for this Product (never trust one from a client). */
export function isPhotoPathOf(productId: string, path: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return (
    folder === productId &&
    rest.length === 0 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(file ?? "")
  );
}

/** A photo's alt text: what the Admin wrote, or the Product's name. */
export function photoAlt(alt: string | null, productName: string): string {
  return alt?.trim() || productName;
}

export const NO_IMAGE_MESSAGE = "Add a photo before this Product can be Available or Sold out.";

/** A Product can leave Hidden only when it has something to show: a photo or built-in artwork. */
export function canLeaveHidden(product: { photoCount: number; hasArtwork: boolean }): boolean {
  return product.photoCount > 0 || product.hasArtwork;
}

/** The public address of a stored photo, given the Supabase project's URL. */
export function photoUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}
