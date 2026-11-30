import { expect, type Page, type TestInfo } from "@playwright/test";
import { approvedAddress, signIn } from "./admin";
import { hydrated, press } from "./helpers";

/** Sign in for real as an Admin of this test's own (see `approvedAddress`), ending on Inventory. */
export async function signInForTest(page: Page, testInfo: TestInfo) {
  const name = testInfo.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  const address = await approvedAddress(testInfo, name);
  await signIn(page, address);
  return address;
}

/** The Status control on a Product's row in the Inventory list. */
export const statusControl = (page: Page, name: string) => page.getByRole("group", { name: `Status of ${name}` });

/** A Product's row in the Inventory list. */
export const inventoryRow = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name }) });

/**
 * Tap a Status on the list and wait until the server has answered, so the storefront has been
 * refreshed by the time the next page is opened.
 */
export async function chooseStatus(page: Page, name: string, status: "Available" | "Sold out" | "Hidden") {
  const answered = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/admin/inventory");
  await press(statusControl(page, name).getByRole("button", { name: status }));
  await expect(statusControl(page, name).getByRole("button", { name: status, pressed: true })).toBeVisible();
  expect((await answered).ok()).toBe(true);
}

/** Open a Product's edit form from the list and wait for it to be ready to type in. */
export async function openEditor(page: Page, name: string) {
  await page.goto("/admin/inventory");
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await hydrated(page.getByRole("button", { name: "Save changes" }));
}

export const sizeFields = (page: Page, n: number) => page.getByRole("group", { name: `Size ${n}`, exact: true });
export const groupFields = (page: Page, n: number) => page.getByRole("group", { name: `Choice group ${n}`, exact: true });

/** Save the open edit form and wait for the confirmation (the shop is refreshed before it shows). */
export async function saveChanges(page: Page) {
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
}

/** A Category's row on the Categories screen. */
export const categoryRow = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

/** The Categories' names on the Categories screen, in order. */
export const categoryNames = (page: Page) => page.getByRole("region", { name: "All Categories" }).getByRole("heading", { level: 2 });

/** Open the Categories screen from the Inventory list and wait for it to be ready. */
export async function openCategories(page: Page) {
  await page.goto("/admin/inventory");
  await page.getByRole("link", { name: "Categories", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your Categories" })).toBeVisible();
  await hydrated(page.getByRole("button", { name: "Add Category" }));
}

/** Add a Category on the Categories screen and wait until it is listed. */
export async function addCategory(page: Page, name: string, shortName = "") {
  const form = page.getByRole("form", { name: "New Category" });
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByLabel("Short name").fill(shortName);
  await form.getByRole("button", { name: "Add Category" }).click();
  await expect(form.getByRole("status")).toHaveText(`${name} added.`);
  await expect(categoryRow(page, name)).toBeVisible();
}
