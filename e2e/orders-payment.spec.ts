import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, deleteOrders, resetDatabase, restoreSampleOrders, savedOrder } from "./db";
import { press, settle } from "./helpers";
import { signInForTest } from "./inventory";
import {
  chooseOrder,
  confirmCancel,
  openOrders,
  openOverview,
  orderDetails,
  salesTotal,
  stageButton,
  takeStep,
} from "./orders-admin";
import { HAS_STRIPE_KEYS, PAYS, atCheckout, fillCard, payButton } from "./payment";

/*
 * From paying in the store to the Order in the admin, with a real payment and a real refund in
 * Stripe's test mode. Without the keys they are skipped and say so; they never pass without paying.
 */
/** What "Fill with sample details" enters. */
const CUSTOMER = "Sample Customer";

test.describe.configure({ mode: "serial" });
test.skip(!HAS_STRIPE_KEYS, "Stripe test keys are not set: nothing was paid or refunded and this journey has not run.");
test.setTimeout(90_000);

// The next test resets the database: let what this one asked for be answered first.
test.afterEach(({ page }) => settle(page));
test.beforeEach(async () => {
  await resetDatabase();
  await deleteOrders();
});
test.afterAll(async () => {
  await restoreSampleOrders();
  await resetDatabase();
  await closeDatabase();
});

async function buy(page: Page, isMobile: boolean) {
  await atCheckout(page, isMobile);
  await fillCard(page, PAYS);
  await press(payButton(page));
  await expect(page).toHaveURL(/\/order\/[\w-]{43}$/, { timeout: 30_000 });
}

test("buys a cake, finds the Order in the admin and moves it to Completed", async ({ page, isMobile }, testInfo) => {
  await buy(page, isMobile);
  await signInForTest(page, testInfo);
  await openOrders(page);
  await chooseOrder(page, CUSTOMER);
  await expect(orderDetails(page).getByRole("list", { name: "Order lines" })).toContainText("Midnight Chocolate");

  await takeStep(page, "Start preparing", "Preparing");
  await takeStep(page, "Mark as Ready", "Ready");
  await takeStep(page, "Mark as Completed", "Completed");
  await expect(stageButton(page, "Cancel Order")).toHaveCount(0);
});

test("cancels a New Order: it is refunded, and the sales total drops", async ({ page, isMobile, request }, testInfo) => {
  await buy(page, isMobile);
  await signInForTest(page, testInfo);
  await openOverview(page);
  await expect(salesTotal(page, "All sales")).toContainText("$52");

  await openOrders(page);
  await chooseOrder(page, CUSTOMER);
  await confirmCancel(page);
  await expect(orderDetails(page).getByRole("status")).toContainText("is now Cancelled.", { timeout: 30_000 });

  // Ask Stripe itself.
  const order = (await savedOrder(CUSTOMER))!;
  const response = await request.get(`https://api.stripe.com/v1/refunds?payment_intent=${order.payment_intent_id}`, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
  });
  expect((await response.json()).data).toMatchObject([{ amount: 5200, status: "succeeded" }]);

  await openOverview(page);
  await expect(salesTotal(page, "All sales")).toContainText("$0");
});
