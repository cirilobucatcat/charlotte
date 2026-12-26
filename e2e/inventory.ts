import { expect, type Page, type TestInfo } from "@playwright/test";
import { approvedAddress, signIn } from "./admin";
import { hydrated, press } from "./helpers";

/** Sign in for real as an Admin of this test's own (see `approvedAddress`), ending on Inventory. */
export async function signInForTest(page: Page, testInfo: TestInfo) {
  const name = testInfo.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  const address = await approvedAddress(testInfo, name);
  await signIn(page, address);
  await page.goto("/admin/inventory");
  await expect(page.getByRole("heading", { level: 1, name: "Your Products" })).toBeVisible();
  return address;
}

/** The Status control of the chosen Product, in the details beside the Products list. */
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
  await chooseProduct(page, name);
  await press(statusControl(page, name).getByRole("button", { name: status }));
  await expect(statusControl(page, name).getByRole("button", { name: status, pressed: true })).toBeVisible();
  expect((await answered).ok()).toBe(true);
}

/** Open a Product's edit form from the list and wait for it to be ready to type in. */
export async function openEditor(page: Page, name: string) {
  await page.goto("/admin/inventory");
  await chooseProduct(page, name);
  await productDetails(page).getByRole("link", { name: "Edit Product" }).click();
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
  const isMobile = (page.viewportSize()?.width ?? 0) < 768;
  await openSection(page, "Categories", isMobile);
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

/** Move to a section with the navigation: on the left from md up, behind "Menu" on a phone. */
export async function openSection(page: Page, section: "Overview" | "Orders" | "Products" | "Categories", isMobile: boolean) {
  let nav = page.getByRole("navigation", { name: "Sections" });
  if (isMobile) {
    await press(page.getByRole("button", { name: "Menu", exact: true }));
    nav = page.getByRole("dialog", { name: "Menu" }).getByRole("navigation", { name: "Sections" });
  }
  await press(nav.getByRole("link", { name: section, exact: true }));
}

/** Choose a Product in the list, so its details (preview, price, Status) show on the right. */
export async function chooseProduct(page: Page, name: string) {
  await press(page.getByRole("button", { name, exact: true }));
  await expect(productDetails(page).getByRole("heading", { level: 2, name })).toBeVisible();
}

/** The right-hand column. */
export const productDetails = (page: Page) => page.getByRole("complementary", { name: "Details" });
