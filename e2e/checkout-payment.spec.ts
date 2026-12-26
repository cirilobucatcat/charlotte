import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, deleteOrders, orderTotals, resetDatabase, setProductStatus } from "./db";
import { headerBag, midnight, press, settle } from "./helpers";
import { HAS_STRIPE_KEYS, PAYS, atCheckout, fillCard, payButton } from "./payment";

/*
 * Buying with Stripe's test cards, in Stripe's own card fields, against Stripe's test mode. These
 * need test keys (STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY) and a network. Without the keys they
 * are skipped and say so; they never pass without paying. They change data, so they run last.
 */
const DECLINES = "4000 0000 0000 0002";
/** What "Fill with sample details" enters. */
const EMAIL = "sample@example.com";

test.describe.configure({ mode: "serial" });
test.skip(!HAS_STRIPE_KEYS, "Stripe test keys are not set: nothing was paid and this journey has not run.");
// Stripe's frame and its API are slower than the local stack.
test.setTimeout(90_000);

// The next test resets the database: let what this one asked for be answered first.
test.afterEach(({ page }) => settle(page));
test.beforeEach(async () => {
  await resetDatabase();
  await deleteOrders();
});
test.afterAll(async () => {
  await deleteOrders();
  await resetDatabase();
  await closeDatabase();
});

async function expectConfirmation(page: Page, total: string) {
  await expect(page).toHaveURL(/\/order\/[\w-]{43}$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Order confirmed" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Order lines" })).toContainText(midnight.name);
  await expect(page.getByRole("main")).toContainText(new RegExp(`Total paid\\s*\\${total}`));
  await expect(headerBag(page, 0)).toBeVisible();
}

test("buys a cake for Collection with a test card", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile);
  await fillCard(page, PAYS);
  await press(payButton(page));

  await expectConfirmation(page, "$52");
  expect(await orderTotals(EMAIL)).toEqual([5200]);
});

test("buys a cake for Delivery, with the $8 fee", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile, "Delivery");
  await fillCard(page, PAYS);
  await expect(payButton(page)).toHaveText("Pay $60");
  await press(payButton(page));

  await expectConfirmation(page, "$60");
  await expect(page.getByRole("main")).toContainText("1 Example Street");
  expect(await orderTotals(EMAIL)).toEqual([6000]);
});

test("a declined card keeps what was typed, and a good one then makes exactly one Order", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile);
  await fillCard(page, DECLINES);
  await press(payButton(page));

  await expect(page.getByRole("alert").filter({ hasText: /declined/i })).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL("/checkout");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Sample Customer");
  expect(await orderTotals(EMAIL)).toEqual([]);

  await fillCard(page, PAYS);
  await press(payButton(page));

  await expectConfirmation(page, "$52");
  expect(await orderTotals(EMAIL)).toEqual([5200]);
});

test("a Product marked Sold out during checkout stops the payment and shows the change", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile);
  await fillCard(page, PAYS);
  await settle(page);
  await setProductStatus(midnight.slug, "sold-out");
  await press(payButton(page));

  await expect(page.getByRole("alert")).toContainText(`${midnight.name} is no longer available.`);
  await expect(page).toHaveURL("/checkout");
  expect(await orderTotals(EMAIL)).toEqual([]);
  await expect(headerBag(page, 1)).toBeVisible();
});

test("leaving without paying makes no Order", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile);
  await fillCard(page, PAYS);
  await page.goto("/");
  expect(await orderTotals(EMAIL)).toEqual([]);
  await expect(headerBag(page, 1)).toBeVisible();
});
