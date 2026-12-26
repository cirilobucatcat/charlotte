import { expect, test, type Page } from "@playwright/test";
import {
  closeDatabase,
  deleteOrders,
  insertOrder,
  resetDatabase,
  restoreSampleOrders,
  savedOrder,
  setOrderStage,
  setProductStatus,
} from "./db";
import { midnight, press, expectTouchTarget, settle } from "./helpers";
import { openSection, signInForTest } from "./inventory";
import {
  chooseOrder,
  confirmCancel,
  openOrders,
  openOverview,
  orderDetails,
  orderRow,
  salesTotal,
  stageButton,
  takeStep,
} from "./orders-admin";

/*
 * The Overview and Orders, with the made-up sample Orders and Orders written straight into the
 * database. Nothing here pays or refunds: orders-payment.spec.ts does, and needs Stripe test keys.
 * They change data, so they run last (see playwright.config.ts).
 */
test.describe.configure({ mode: "serial" });

// The next test resets the database: let what this one asked for be answered first.
test.afterEach(({ page }) => settle(page));
test.beforeEach(async () => {
  await resetDatabase();
  await restoreSampleOrders();
});
test.afterAll(async () => {
  await restoreSampleOrders();
  await resetDatabase();
  await closeDatabase();
});

// The samples: New $72, Preparing $108, Ready $62, Completed $122 (placed over a week ago), and a Cancelled $68.
const NEW = "Avery Sample";
const PREPARING = "Robin Placeholder";
const COMPLETED = "Jamie Madeup";
const CANCELLED = "Alex Fictional";

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** A real-looking paid Order (not a sample), for "Sample Customer". */
const placePaidOrder = (suffix: string) =>
  insertOrder({
    token: `e2e-orders-${suffix}`.padEnd(43, "x"),
    checkoutId: crypto.randomUUID(),
    email: "sample@example.com",
  });

test("/admin opens the Overview: recent Orders, sales without Cancelled ones, Products to see to", async ({
  page,
  isMobile,
}, testInfo) => {
  await setProductStatus(midnight.slug, "sold-out");
  await signInForTest(page, testInfo);
  await openSection(page, "Overview", isMobile);
  await expect(page.getByRole("heading", { level: 1, name: "Your Overview" })).toBeVisible();

  await expect(salesTotal(page, "All sales")).toContainText("$364");
  await expect(salesTotal(page, "All sales")).toContainText("4 Orders");
  await expect(salesTotal(page, "Last 7 days")).toContainText("$242");
  await expect(page.getByRole("list", { name: "Recent Orders" }).getByRole("listitem")).toHaveCount(5);

  const attention = page.getByRole("complementary", { name: "Details" });
  await expect(attention.getByRole("region", { name: "Sold out" }).getByRole("link")).toHaveText([midnight.name]);
  await expect(attention.getByRole("region", { name: "Sample price" }).getByRole("link")).toHaveCount(4);

  // A recent Order leads to its details.
  await press(page.getByRole("list", { name: "Recent Orders" }).getByRole("link", { name: new RegExp(NEW) }));
  await expect(page.getByRole("heading", { level: 1, name: "Your Orders" })).toBeVisible();
  await expect(orderDetails(page)).toContainText(NEW);
});

test("the Orders list is newest first, filters by stage and shows an Order's details", async ({
  page,
  isMobile,
}, testInfo) => {
  await signInForTest(page, testInfo);
  await openSection(page, "Orders", isMobile);
  await expect(page.getByRole("heading", { level: 1, name: "Your Orders" })).toBeVisible();

  const rows = page.getByRole("list", { name: "Orders", exact: true }).getByRole("listitem");
  await expect(rows).toContainText([NEW, PREPARING, "Sam Example", CANCELLED, COMPLETED]);
  await expect(orderRow(page, NEW)).toContainText("14:00 – 16:00");
  await expect(orderRow(page, NEW)).toContainText("Delivery");
  await expect(orderRow(page, NEW)).toContainText("$72");
  await expect(orderRow(page, NEW)).toContainText("New");

  const filter = page.getByRole("navigation", { name: "Filter by Order stage" });
  await press(filter.getByRole("link", { name: "Preparing" }));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(PREPARING);
  await press(filter.getByRole("link", { name: "All" }));
  await expect(rows).toHaveCount(5);

  await chooseOrder(page, NEW);
  const details = orderDetails(page);
  await expect(details.getByRole("list", { name: "Order lines" })).toContainText("Strawberry Charlotte");
  await expect(details).toContainText("Message: “Happy birthday, Mia”");
  await expect(details).toContainText("Sponge: Vanilla chiffon");
  await expect(details).toContainText("avery.sample@example.com");
  await expect(details).toContainText("0000 000 001");
  await expect(details).toContainText("1 Example Street, Sample Town");
  await expect(details).toContainText(/Total\s*\$72/);
  if (isMobile) await expect(details.getByRole("heading", { level: 2 })).toBeInViewport();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("search finds an Order by its number or Customer name, within the chosen stage", async ({ page }, testInfo) => {
  const number = await placePaidOrder("search");
  await signInForTest(page, testInfo);
  await openOrders(page);
  const search = page.getByRole("searchbox", { name: "Search Orders" });
  const rows = page.getByRole("list", { name: "Orders", exact: true }).getByRole("listitem");
  const find = async (text: string) => {
    await search.fill(text);
    await press(page.getByRole("button", { name: "Search", exact: true }));
  };

  await find(String(number));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(`Order ${number} · Sample Customer`);
  await chooseOrder(page, "Sample Customer");
  await expect(search).toHaveValue(String(number));

  await find("robin");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(PREPARING);

  // The stage filter keeps the search, and the two combine.
  const filter = page.getByRole("navigation", { name: "Filter by Order stage" });
  await press(filter.getByRole("link", { name: "Completed" }));
  await expect(page.getByText("No Orders that are Completed match “robin”.")).toBeVisible();
  await find("jamie");
  await expect(rows).toHaveCount(1);
  await expect(filter.getByRole("link", { name: "Completed" })).toHaveAttribute("aria-current", "true");

  await expectTouchTarget(page.getByRole("link", { name: "Clear search" }));
  await press(page.getByRole("link", { name: "Clear search" }));
  await expect(search).toHaveValue("");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(COMPLETED);
});

test("an Order moves from New to Completed, and then offers no Cancel", async ({ page }, testInfo) => {
  await signInForTest(page, testInfo);
  await openOrders(page);
  await chooseOrder(page, NEW);

  await takeStep(page, "Start preparing", "Preparing");
  await takeStep(page, "Mark as Ready", "Ready");
  await takeStep(page, "Mark as Completed", "Completed");

  await expect(orderRow(page, NEW)).toContainText("Completed");
  await expect(stageButton(page, "Cancel Order")).toHaveCount(0);
  expect((await savedOrder(NEW))?.stage).toBe("completed");

  await chooseOrder(page, COMPLETED);
  await expect(stageButton(page, "Cancel Order")).toHaveCount(0);
  await chooseOrder(page, CANCELLED);
  await expect(stageButton(page, "Cancel Order")).toHaveCount(0);
});

test("cancelling a sample Order asks first, then the sales total drops", async ({ page }, testInfo) => {
  await signInForTest(page, testInfo);
  await openOrders(page);
  await chooseOrder(page, NEW);

  await press(stageButton(page, "Cancel Order"));
  await press(stageButton(page, "Keep Order"));
  expect((await savedOrder(NEW))?.stage).toBe("new");

  await confirmCancel(page);
  await expect(orderDetails(page).getByRole("status")).toContainText("is now Cancelled.");
  expect((await savedOrder(NEW))?.stage).toBe("cancelled");

  await openOverview(page);
  await expect(salesTotal(page, "All sales")).toContainText("$292");
});

test("an Order whose payment cannot be refunded is not Cancelled, and the page says so", async ({ page }, testInfo) => {
  await deleteOrders();
  // Its payment is not one Stripe has (and without keys there is no Stripe to ask).
  await placePaidOrder(testInfo.project.name);
  await signInForTest(page, testInfo);
  await openOrders(page);
  await chooseOrder(page, "Sample Customer");

  await confirmCancel(page);
  await expect(orderDetails(page).getByRole("alert")).toContainText("this Order is not Cancelled");
  expect((await savedOrder("Sample Customer"))?.stage).toBe("new");
  // It carries on as before.
  await takeStep(page, "Start preparing", "Preparing");
});

test("a step is checked against the saved stage, not the page's", async ({ page }, testInfo) => {
  await signInForTest(page, testInfo);
  await openOrders(page);
  await chooseOrder(page, NEW);
  await setOrderStage((await savedOrder(NEW))!.number, "ready");

  await press(stageButton(page, "Start preparing"));
  await expect(orderDetails(page).getByRole("alert")).toContainText("This Order is Ready now");
  await expect(stageButton(page, "Mark as Completed")).toBeVisible();
  expect((await savedOrder(NEW))?.stage).toBe("ready");
});

test("signed out, Orders pages go to sign-in", async ({ page }) => {
  const { number } = (await savedOrder(NEW))!;
  for (const path of ["/admin", "/admin/orders", `/admin/orders?order=${number}`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await expect(page.getByText(NEW)).toHaveCount(0);
  }
});

for (const action of ["advance", "cancel"] as const) {
  test(`signed out, the ${action} action on an Order is refused`, async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openOrders(page);
    await chooseOrder(page, NEW);
    if (action === "cancel") await press(stageButton(page, "Cancel Order"));

    await page.context().clearCookies();
    await press(stageButton(page, action === "cancel" ? "Yes, cancel it" : "Start preparing"));

    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    expect((await savedOrder(NEW))?.stage).toBe("new");
  });
}

for (const width of [375, 768, 1280]) {
  test(`the Overview and Orders fit at ${width}px`, async ({ page, isMobile }, testInfo) => {
    test.skip(isMobile, "One browser is enough for widths");
    await signInForTest(page, testInfo);
    await page.setViewportSize({ width, height: 800 });
    await openOverview(page);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await openOrders(page);
    await chooseOrder(page, NEW);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}
