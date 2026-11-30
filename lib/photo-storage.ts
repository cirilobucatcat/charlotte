import "server-only";
import { createClient } from "./supabase/server";
import { supabaseEnv } from "./supabase/config";
import { PHOTO_BUCKET } from "./photos";

/*
 * Inventory's use of Supabase Storage. Every call uses the signed-in Admin's own session (never a
 * service-role key): the bucket's policies (supabase/migrations, *_photo_storage.sql) let only an
 * approved Admin add, see or remove objects, and the bucket itself enforces the types and the 5 MB
 * limit. Callers have already passed `requireAdmin()`.
 */

async function bucket() {
  return (await createClient()).storage.from(PHOTO_BUCKET);
}

/**
 * A one-time address the browser can send one photo to directly, so the file never passes through a
 * server action (which has a small body limit). It also carries the project's public key, because
 * Storage expects it on the upload request; that key is public by design.
 */
export async function createUploadTarget(path: string) {
  const { data, error } = await (await bucket()).createSignedUploadUrl(path);
  if (error || !data) throw error ?? new Error("Storage gave no upload address.");
  return { signedUrl: data.signedUrl, publicKey: supabaseEnv().key };
}

/** Whether an object is stored at `path`. */
export async function photoIsStored(path: string): Promise<boolean> {
  const { data } = await (await bucket()).exists(path);
  return data;
}

/** Deletes the stored files. Throws when Storage refuses, so a caller can leave its records alone. */
export async function removeStoredPhotos(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await (await bucket()).remove(paths);
  if (error) throw error;
}
