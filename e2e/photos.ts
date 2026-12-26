import { crc32, deflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";
import { hydrated, settle } from "./helpers";

/** A small solid-colour PNG, so a journey can upload a real photo without a file in the repo. */
export function solidPng(red: number, green: number, blue: number, size = 16): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [red, green, blue]).flat())]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export type PhotoFile = { name: string; mimeType: string; buffer: Buffer };

/** The photos on the edit page, one per "Photo n" group. */
export const photoRow = (page: Page, n: number) => page.getByRole("group", { name: `Photo ${n}`, exact: true });

/** Choose a file for "Add a photo" once React is ready for it. */
export async function choosePhoto(page: Page, file: PhotoFile) {
  const input = page.getByLabel("Add a photo");
  await hydrated(input);
  await settle(page);
  await input.setInputFiles(file);
}

/** Add a photo and wait until it is listed. */
export async function addPhoto(page: Page, n: number, file: PhotoFile) {
  await choosePhoto(page, file);
  await expect(photoRow(page, n)).toBeVisible();
}
