import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, deleteOrders, orderTotals, resetDatabase, setProductStatus } from "./db";
import {
  chooseFirstTime,
  fulfilment,
  headerBag,
  midnight,
  press,
  quickAdd,
  strawberry,
  summary,
} from "./helpers";

/*
 * Buying with Stripe's test cards, in Stripe's own card fields, against Stripe's test mode. These
 * need test keys (STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY) and a network. Without the keys they
 * are skipped and say so; they never pass without paying. They change data, so they run last.
 */
const HAS_STRIPE_KEYS = !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY);
const PAYS = "4242 4242 4242 4242";
const DECLINES = "4000 0000 0000 0002";
/** What "Fill with sample details" enters. */
const EMAIL = "sample@example.com";

test.describe.configure({ mode: "serial" });
test.skip(!HAS_STRIPE_KEYS, "Stripe test keys are not set: nothing was paid and this journey has not run.");
// Stripe's frame and its API are slower than the local stack.
test.setTimeout(90_000);

test.beforeEach(async () => {
  await resetDatabase();
  await deleteOrders();
});
test.afterAll(async () => {
  await deleteOrders();
  await resetDatabase();
  await closeDatabase();
});

const cardFrame = (page: Page) => page.frameLocator('iframe[title="Secure payment input frame"]').first();

async function fillCard(page: Page, number: string) {
  const frame = cardFrame(page);
  await frame.getByPlaceholder("1234 1234 1234 1234").fill(number);
  await frame.getByPlaceholder("MM / YY").fill("12 / 34");
  await frame.getByPlaceholder("CVC").fill("123");
  // Asked for in some countries only.
  const postcode = frame.getByRole("textbox", { name: /zip|postal/i });
  if (await postcode.count()) await postcode.fill("12345");
}

/** One Midnight Chocolate (6″, $52) in the Bag, then on to checkout with everything filled in. */
async function atCheckout(page: Page, isMobile: boolean, how: "Collection" | "Delivery" = "Collection") {
  await page.goto("/");
  await quickAdd(page, midnight.name, isMobile);
  await headerBag(page, 1).click();
  if (how === "Delivery") await press(fulfilment(page, "Delivery"));
  await press(summary(page).getByRole("link", { name: "Checkout" }));
  await press(page.getByRole("button", { name: "Fill with sample details" }));
  await chooseFirstTime(page);
}

const payButton = (page: Page) => page.getByRole("button", { name: /^Pay/ });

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
  await expect(page.getByLabel("Name")).toHaveValue("Sample Customer");
  expect(await orderTotals(EMAIL)).toEqual([]);

  await fillCard(page, PAYS);
  await press(payButton(page));

  await expectConfirmation(page, "$52");
  expect(await orderTotals(EMAIL)).toEqual([5200]);
});

test("a Product marked Sold out during checkout stops the payment and shows the change", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile);
  await fillCard(page, PAYS);
  await setProductStatus(midnight.slug, "sold-out");
  await press(payButton(page));

  await expect(page.getByRole("alert")).toContainText(`${midnight.name} is no longer available.`);
  await expect(page).toHaveURL("/checkout");
  expect(await orderTotals(EMAIL)).toEqual([]);
  await expect(headerBag(page, 1)).toBeVisible();
  await expect(page.getByText(strawberry.name)).toHaveCount(0);
});

test("leaving without paying makes no Order", async ({ page, isMobile }) => {
  await atCheckout(page, isMobile);
  await fillCard(page, PAYS);
  await page.goto("/");
  expect(await orderTotals(EMAIL)).toEqual([]);
  await expect(headerBag(page, 1)).toBeVisible();
});
