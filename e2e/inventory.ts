import { expect, type Page, type Request, type TestInfo } from "@playwright/test";
import { approvedAddress, signIn } from "./admin";
import { change, hydrated, press, settle } from "./helpers";

/** Sign in for real as an Admin of this test's own (see `approvedAddress`), ending on Inventory. */
export async function signInForTest(page: Page, testInfo: TestInfo) {
  const name = testInfo.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  const address = await approvedAddress(testInfo, name);
  await signIn(page, address);
  await page.goto("/admin/inventory");
  await expect(page.getByRole("heading", { level: 1, name: "Your Products" })).toBeVisible();
  return address;
}

/** Go to a page of Charlotte's admin, letting whatever page is open finish first (see `settle`). */
export async function openAdmin(page: Page, path = "/admin/inventory") {
  await settle(page);
  await page.goto(path);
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
  await change(page, statusControl(page, name).getByRole("button", { name: status }));
  await expect(statusControl(page, name).getByRole("button", { name: status, pressed: true })).toBeVisible();
  expect((await answered).ok()).toBe(true);
}

/** Open a Product's edit form from the list and wait for it to be ready to type in. */
export async function openEditor(page: Page, name: string) {
  await openAdmin(page);
  await chooseProduct(page, name);
  await navigated(page, async () => {
    await productDetails(page).getByRole("link", { name: "Edit Product" }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  });
  await hydrated(page.getByRole("button", { name: "Save changes" }));
}

export const sizeFields = (page: Page, n: number) => page.getByRole("group", { name: `Size ${n}`, exact: true });
export const groupFields = (page: Page, n: number) => page.getByRole("group", { name: `Choice group ${n}`, exact: true });

/** Save the open edit form and wait for the confirmation (the shop is refreshed before it shows). */
export async function saveChanges(page: Page) {
  await change(page, page.getByRole("button", { name: "Save changes" }));
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
}

/** A Category's row on the Categories screen. */
export const categoryRow = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

/** The Categories' names on the Categories screen, in order. */
export const categoryNames = (page: Page) => page.getByRole("region", { name: "All Categories" }).getByRole("heading", { level: 2 });

/** Open the Categories screen from the Inventory list and wait for it to be ready. */
export async function openCategories(page: Page) {
  await openAdmin(page);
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
  await change(page, form.getByRole("button", { name: "Add Category" }));
  await expect(form.getByRole("status")).toHaveText(`${name} added.`);
  await expect(categoryRow(page, name)).toBeVisible();
}

const SECTION_PATHS = {
  Overview: /\/admin$/,
  Orders: /\/admin\/orders$/,
  Products: /\/admin\/inventory$/,
  Categories: /\/admin\/inventory\/categories$/,
};

/** Move to a section with the navigation: on the left from md up, behind "Menu" on a phone. */
export async function openSection(page: Page, section: "Overview" | "Orders" | "Products" | "Categories", isMobile: boolean) {
  let nav = page.getByRole("navigation", { name: "Sections" });
  if (isMobile) {
    await press(page.getByRole("button", { name: "Menu", exact: true }));
    nav = page.getByRole("dialog", { name: "Menu" }).getByRole("navigation", { name: "Sections" });
  }
  await navigated(page, async () => {
    await press(nav.getByRole("link", { name: section, exact: true }));
    await expect(page).toHaveURL(SECTION_PATHS[section]);
  });
}

/**
 * Run a click that moves to another page inside the app, and wait until what it asked for has
 * arrived. The address and heading change while the page is still streaming; a `goto` then cuts the
 * stream off, Next.js falls back to loading the page whole, and WebKit reports that as interrupting
 * the `goto`. (`networkidle` says nothing about a move inside the app.)
 */
async function navigated(page: Page, click: () => Promise<void>) {
  const open = new Set<Request>();
  // Prefetches are left out: the bodies of some never finish, and cutting one off does no harm.
  const started = (request: Request) => request.headers()["next-router-prefetch"] || open.add(request);
  const ended = (request: Request) => open.delete(request);
  page.on("request", started).on("requestfinished", ended).on("requestfailed", ended);
  try {
    await click();
    await expect.poll(() => open.size).toBe(0);
  } finally {
    page.off("request", started).off("requestfinished", ended).off("requestfailed", ended);
  }
}

/** Choose a Product in the list, so its details (preview, price, Status) show on the right. */
export async function chooseProduct(page: Page, name: string) {
  await press(page.getByRole("button", { name, exact: true }));
  await expect(productDetails(page).getByRole("heading", { level: 2, name })).toBeVisible();
}

/** The right-hand column. */
export const productDetails = (page: Page) => page.getByRole("complementary", { name: "Details" });
