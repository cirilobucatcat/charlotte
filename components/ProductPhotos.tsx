"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import {
  addUploadedPhoto,
  movePhoto,
  removePhoto,
  requestPhotoUpload,
  savePhotoAlt,
  type PhotosResult,
} from "@/app/admin/(frame)/inventory/actions";
import { hasArtwork } from "@/lib/artwork";
import { FULL_MESSAGE, MAX_PHOTOS, PHOTO_TYPES, TOO_BIG_MESSAGE, WRONG_TYPE_MESSAGE, validatePhotoFile, type PhotoView } from "@/lib/photos";
import { Arch } from "./Arch";
import { FieldError } from "./FormFields";
import { ProductMedia } from "./ProductMedia";
import { TextField } from "./TextField";

const rowButton =
  "h-11 min-w-11 cursor-pointer text-[13px] font-medium tracking-[0.16em] uppercase transition-colors enabled:hover:text-rose disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60";

/**
 * A Product's photos on the edit page: add (up to four), reorder, remove and write alt text. Each
 * change is saved straight away, apart from the rest of the form: the file goes from the browser
 * directly to Storage (a server action only checks the Admin and hands out a one-time address),
 * and removing a photo deletes its stored file. The first photo is the main image, shown live by
 * `ArchPreviews`.
 */
export function ProductPhotos({
  productId,
  productName,
  tint,
  photos,
  onChange,
}: {
  productId: string;
  /** The name as typed in the form: it is what an empty alt text falls back to. */
  productName: string;
  /** The Tint's hex colour. */
  tint: string;
  photos: PhotoView[];
  onChange: (photos: PhotoView[]) => void;
}) {
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [busy, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const disabled = busy || uploading;

  /** Run a photo action and show its answer. */
  function run(action: () => Promise<PhotosResult>, done?: string) {
    setError(undefined);
    setMessage(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          onChange(result.photos);
          setMessage(done);
        } else setError(result.error);
      } catch {
        setError("The photos could not be changed. Check your connection and try again.");
      }
    });
  }

  async function upload(file: File) {
    setError(undefined);
    setMessage(undefined);
    const problem = validatePhotoFile(file) ?? (photos.length >= MAX_PHOTOS ? FULL_MESSAGE : null);
    if (problem) {
      setError(problem);
      return;
    }

    setUploading(true);
    try {
      const target = await requestPhotoUpload(productId, { type: file.type, size: file.size });
      if (!target.ok) {
        setError(target.error);
        return;
      }
      // Straight to Storage, so the file never passes through a server action's body limit.
      const body = new FormData();
      body.append("cacheControl", "3600");
      body.append("", file);
      const sent = await fetch(target.signedUrl, {
        method: "PUT",
        body,
        headers: { apikey: target.publicKey, authorization: `Bearer ${target.publicKey}`, "x-upsert": "false" },
      });
      if (!sent.ok) {
        setError(
          sent.status === 413 || sent.status === 415
            ? `${WRONG_TYPE_MESSAGE} ${TOO_BIG_MESSAGE}`
            : "The photo could not be uploaded. Try again.",
        );
        return;
      }
      const added = await addUploadedPhoto(productId, target.path);
      if (added.ok) {
        onChange(added.photos);
        setMessage("Photo added. The shop shows it now.");
      } else setError(added.error);
    } catch {
      setError("The photo could not be uploaded. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {photos.length > 0 && (
        <ol className="flex flex-col">
          {photos.map((photo, i) => {
            const n = i + 1;
            return (
              <li
                key={photo.id}
                role="group"
                aria-label={`Photo ${n}`}
                className="flex flex-col gap-4 border-t border-line py-5 sm:flex-row sm:items-start sm:gap-6"
              >
                <span
                  aria-hidden="true"
                  className="relative block h-26 w-[82px] flex-none overflow-hidden rounded-arch"
                  style={{ backgroundColor: tint }}
                >
                  <Image src={photo.url} alt="" fill sizes="82px" className="object-cover object-bottom" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  {i === 0 && <p className="text-xs font-medium tracking-[0.2em] uppercase">Main image</p>}
                  <AltText
                    key={`${photo.id}:${photo.alt}`}
                    n={n}
                    saved={photo.alt}
                    fallback={productName}
                    disabled={disabled}
                    onSave={(alt) => run(() => savePhotoAlt(productId, photo.id, alt), `Alt text for photo ${n} saved.`)}
                  />
                  <div className="flex flex-wrap items-center gap-x-5">
                    <button
                      type="button"
                      className={rowButton}
                      disabled={disabled || i === 0}
                      aria-label={`Move photo ${n} earlier`}
                      onClick={() => run(() => movePhoto(productId, photo.id, "earlier"))}
                    >
                      Earlier
                    </button>
                    <button
                      type="button"
                      className={rowButton}
                      disabled={disabled || i === photos.length - 1}
                      aria-label={`Move photo ${n} later`}
                      onClick={() => run(() => movePhoto(productId, photo.id, "later"))}
                    >
                      Later
                    </button>
                    <button
                      type="button"
                      className={rowButton}
                      disabled={disabled}
                      aria-label={`Remove photo ${n}`}
                      onClick={() => run(() => removePhoto(productId, photo.id), `Photo ${n} removed.`)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-col gap-3 border-t border-line pt-6">
        {photos.length < MAX_PHOTOS ? (
          <label
            className={`flex h-12 w-fit items-center justify-center rounded-full border border-ink px-6 text-xs font-medium tracking-[0.18em] uppercase transition-colors outline-offset-3 outline-rose has-focus-visible:outline-2 ${
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-ink hover:text-ground"
            }`}
          >
            <input
              type="file"
              accept={PHOTO_TYPES.join(",")}
              disabled={disabled}
              aria-describedby={error ? "photos-error" : undefined}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void upload(file);
              }}
            />
            Add a photo
          </label>
        ) : (
          <p className="text-[15px] font-light text-muted">This Product has {MAX_PHOTOS} photos. Remove one to add another.</p>
        )}
        <FieldError id="photos-error">{error}</FieldError>
        {uploading && (
          <p role="status" className="text-[15px] font-light">
            Uploading…
          </p>
        )}
        {message && !uploading && (
          <p role="status" className="flex items-start gap-3 text-[15px] leading-[1.7] font-light">
            <span aria-hidden="true" className="mt-[11px] size-2 flex-none rounded-full bg-pink" />
            {message}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * The live preview: the main photo framed as the shop does, filling the arch from the bottom centre
 * on the Product's Tint, once as the 3/4 card and once as the 4/5 product page.
 */
export function ArchPreviews({ slug, photoUrl, tint }: { slug: string; photoUrl?: string; tint: string }) {
  return (
    <div className="grid max-w-[360px] grid-cols-2 items-end gap-4">
      <Preview label="Card" ratio="aspect-3/4" slug={slug} photoUrl={photoUrl} tint={tint} />
      <Preview label="Product page" ratio="aspect-4/5" slug={slug} photoUrl={photoUrl} tint={tint} />
    </div>
  );
}

/** One arch of the live preview: the main photo or the built-in artwork as the shop frames it, or nothing yet. */
function Preview({
  label,
  ratio,
  slug,
  photoUrl,
  tint,
}: {
  label: string;
  ratio: "aspect-3/4" | "aspect-4/5";
  slug: string;
  photoUrl?: string;
  tint: string;
}) {
  return (
    <figure className="m-0 flex flex-col gap-2.5">
      {photoUrl || hasArtwork(slug) ? (
        <ProductMedia slug={slug} tint={tint} image={photoUrl} ratio={ratio} className="w-full" sizes="220px" />
      ) : (
        <Arch className={`${ratio} w-full`} style={{ backgroundColor: tint }}>
          <span className="mx-auto mb-[40%] self-end px-4 text-center text-[13px] font-light text-muted">No photo yet</span>
        </Arch>
      )}
      <figcaption className="text-xs font-medium tracking-[0.2em] uppercase">{label}</figcaption>
    </figure>
  );
}

/** A photo's alt text with its own Save button; empty means the Product's name is used. */
function AltText({
  n,
  saved,
  fallback,
  disabled,
  onSave,
}: {
  n: number;
  saved: string;
  fallback: string;
  disabled: boolean;
  onSave: (alt: string) => void;
}) {
  const [draft, setDraft] = useState(saved);
  return (
    <div className="flex flex-col gap-2">
      <TextField
        label={`Alt text for photo ${n}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={fallback}
        autoComplete="off"
      />
      <p className="text-[13px] font-light text-muted">Leave it empty to use the Product&rsquo;s name.</p>
      <button
        type="button"
        className={`${rowButton} self-start`}
        disabled={disabled || draft.trim() === saved.trim()}
        aria-label={`Save alt text for photo ${n}`}
        onClick={() => onSave(draft)}
      >
        Save alt text
      </button>
    </div>
  );
}
