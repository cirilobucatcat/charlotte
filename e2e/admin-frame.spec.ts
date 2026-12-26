import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, resetDatabase } from "./db";
import { card, hydrated, midnight, petits, press, strawberry, settle } from "./helpers";
import { chooseProduct, chooseStatus, openEditor, openSection, productDetails, saveChanges, signInForTest, statusControl, openAdmin } from "./inventory";

/*
 * The frame of Charlotte's admin: navigation, details on the right, phones. These change the
 * catalogue, so they run last, one project at a time (see playwright.config.ts).
 */
test.describe.configure({ mode: "serial" });

// The next test resets the database: let what this one asked for be answered first.
test.afterEach(({ page }) => settle(page));
test.beforeEach(resetDatabase);
test.afterAll(async () => {
  await resetDatabase();
  await closeDatabase();
});

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The link marked as the current section, wherever the navigation is shown. */
async function expectCurrent(page: Page, section: string, isMobile: boolean) {
  if (isMobile) await press(page.getByRole("button", { name: "Menu", exact: true }));
  await expect(page.getByRole("navigation", { name: "Sections" }).locator('[aria-current="page"]')).toHaveText([section]);
  if (isMobile) await page.getByRole("button", { name: "Close menu" }).click();
}

test("the navigation moves between Products and Categories and marks the current one", async ({ page, isMobile }, testInfo) => {
  await signInForTest(page, testInfo);
  await expect(page.getByRole("banner").getByRole("link", { name: "Charlotte's admin" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "View shop" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("contentinfo")).toContainText("Charlotte is a concept shop. No real orders or payments.");
  await expectCurrent(page, "Products", isMobile);

  await openSection(page, "Categories", isMobile);
  await expect(page.getByRole("heading", { level: 1, name: "Your Categories" })).toBeVisible();
  await expectCurrent(page, "Categories", isMobile);

  await openSection(page, "Products", isMobile);
  await expect(page.getByRole("heading", { level: 1, name: "Your Products" })).toBeVisible();
  await expectCurrent(page, "Products", isMobile);
});

test("choosing a Product shows its details, and a Status change there reaches the shop", async ({ page }, testInfo) => {
  await signInForTest(page, testInfo);
  await chooseProduct(page, midnight.name);
  await expect(productDetails(page)).toContainText("From $52");
  await expect(productDetails(page).getByRole("link", { name: "Edit Product" })).toBeVisible();

  await chooseStatus(page, midnight.name, "Sold out");
  await page.goto("/");
  await expect(card(page, midnight.name).getByText("Sold out", { exact: true }).first()).toBeVisible();
});

test("the edit form keeps Save and the preview at hand, and saves", async ({ page, isMobile }, testInfo) => {
  await signInForTest(page, testInfo);
  await openEditor(page, strawberry.name);
  const details = productDetails(page);
  await expect(details.getByRole("group", { name: "Status", exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: "Duplicate" })).toBeVisible();
  await expect(details.getByText("Product page", { exact: true })).toBeVisible();

  // Far down the form, Save is still on screen.
  await page.getByLabel("Group name").first().scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeInViewport();
  if (!isMobile) await expect(details.getByText("Product page", { exact: true })).toBeInViewport();

  await page.getByLabel("Notes", { exact: true }).fill("Vanilla · strawberry · cream");
  await saveChanges(page);
  await page.goto("/");
  await expect(card(page, strawberry.name)).toContainText("Vanilla · strawberry · cream");
});

test("on a phone: the menu, another section, and saving a Product without sideways scroll", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "Phone project only");
  await signInForTest(page, testInfo);
  await openSection(page, "Categories", isMobile);
  await expect(page.getByRole("heading", { level: 1, name: "Your Categories" })).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(0);

  await openSection(page, "Products", isMobile);
  await expect(page.getByRole("heading", { level: 1, name: "Your Products" })).toBeVisible();
  // Stay in the app from here, as a person would: choose the Product, then edit it.
  await chooseProduct(page, petits.name);
  await productDetails(page).getByRole("link", { name: "Edit Product" }).click();
  await expect(page.getByRole("heading", { level: 1, name: petits.name })).toBeVisible();
  await hydrated(page.getByRole("button", { name: "Save changes" }));
  await page.getByLabel("Notes", { exact: true }).fill("Rose · pistachio · cream");
  await saveChanges(page);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  const save = await page.getByRole("button", { name: "Save changes" }).boundingBox();
  expect(save?.height).toBeGreaterThanOrEqual(44);
});

for (const width of [375, 768, 1280]) {
  test(`every screen fits at ${width}px`, async ({ page, isMobile }, testInfo) => {
    test.skip(isMobile, "One browser is enough for widths");
    await signInForTest(page, testInfo);
    await page.setViewportSize({ width, height: 800 });
    await openAdmin(page);
    await chooseProduct(page, midnight.name);
    await expect(statusControl(page, midnight.name)).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    for (const path of ["/admin/inventory/categories", "/admin/inventory/new"]) {
      await openAdmin(page, path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    }
    await openEditor(page, midnight.name);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}
