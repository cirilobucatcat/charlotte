import { describe, expect, it } from "vitest";
import { MAX_PHOTOS, photoUrl, NO_IMAGE_MESSAGE, canLeaveHidden, isPhotoPathOf, photoAlt, photoPath, validatePhotoFile } from "./photos";

const MB = 1024 * 1024;

describe("validatePhotoFile", () => {
  it("accepts JPEG, PNG and WebP up to 5 MB", () => {
    expect(validatePhotoFile({ type: "image/jpeg", size: 1 * MB })).toBeNull();
    expect(validatePhotoFile({ type: "image/png", size: 5 * MB })).toBeNull();
    expect(validatePhotoFile({ type: "image/webp", size: 200 })).toBeNull();
  });

  it("refuses a file over 5 MB and says so", () => {
    expect(validatePhotoFile({ type: "image/jpeg", size: 6 * MB })).toBe("Use a photo of 5 MB or less.");
    expect(validatePhotoFile({ type: "image/jpeg", size: 5 * MB + 1 })).toBe("Use a photo of 5 MB or less.");
  });

  it("refuses other types, GIF included", () => {
    expect(validatePhotoFile({ type: "image/gif", size: 1000 })).toBe("Use a JPEG, PNG or WebP photo.");
    expect(validatePhotoFile({ type: "application/pdf", size: 1000 })).toBe("Use a JPEG, PNG or WebP photo.");
    expect(validatePhotoFile({ type: "", size: 1000 })).toBe("Use a JPEG, PNG or WebP photo.");
  });

  it("refuses an empty file", () => {
    expect(validatePhotoFile({ type: "image/png", size: 0 })).toBe("That file is empty.");
  });
});

describe("photo paths", () => {
  const product = "0b0f1d9e-1111-4222-8333-444455556666";
  const photo = "9a9a9a9a-aaaa-4bbb-8ccc-ddddeeeeffff";

  it("keeps a Product's photos under its own folder, with the extension of the type", () => {
    expect(photoPath(product, photo, "image/jpeg")).toBe(`${product}/${photo}.jpg`);
    expect(photoPath(product, photo, "image/png")).toBe(`${product}/${photo}.png`);
    expect(photoPath(product, photo, "image/webp")).toBe(`${product}/${photo}.webp`);
  });

  it("recognises only a stored path of that Product", () => {
    expect(isPhotoPathOf(product, `${product}/${photo}.webp`)).toBe(true);
    expect(isPhotoPathOf(product, `${photo}/${photo}.webp`)).toBe(false);
    expect(isPhotoPathOf(product, `${product}/../${photo}.webp`)).toBe(false);
    expect(isPhotoPathOf(product, `${product}/${photo}.gif`)).toBe(false);
    expect(isPhotoPathOf(product, `${product}/${photo}.webp/extra`)).toBe(false);
  });
});

describe("photoAlt", () => {
  it("defaults to the Product's name and can be overridden", () => {
    expect(photoAlt(null, "Vanilla Cupcakes")).toBe("Vanilla Cupcakes");
    expect(photoAlt("  ", "Vanilla Cupcakes")).toBe("Vanilla Cupcakes");
    expect(photoAlt(" A box of six, from above ", "Vanilla Cupcakes")).toBe("A box of six, from above");
  });
});

describe("canLeaveHidden", () => {
  it("needs a photo or built-in artwork", () => {
    expect(canLeaveHidden({ photoCount: 1, hasArtwork: false })).toBe(true);
    expect(canLeaveHidden({ photoCount: 0, hasArtwork: true })).toBe(true);
    expect(canLeaveHidden({ photoCount: 0, hasArtwork: false })).toBe(false);
  });

  it("explains itself in a plain sentence", () => {
    expect(NO_IMAGE_MESSAGE).toBe("Add a photo before this Product can be Available or Sold out.");
  });
});

describe("limits", () => {
  it("allows four photos", () => {
    expect(MAX_PHOTOS).toBe(4);
  });
});

describe("photoUrl", () => {
  it("is the public address of the object in the bucket, however the base ends", () => {
    const expected = "http://127.0.0.1:54321/storage/v1/object/public/product-photos/p/a.jpg";
    expect(photoUrl("http://127.0.0.1:54321", "p/a.jpg")).toBe(expected);
    expect(photoUrl("http://127.0.0.1:54321/", "p/a.jpg")).toBe(expected);
  });
});
