import { expect, test } from "@playwright/test";
import { addAdmin, closeDatabase, productStatus, removeAdmin, resetDatabase, setProductStatus } from "./db";
import {
  addToBagButton,
  bagLine,
  card,
  gridNames,
  headerBag,
  lemon,
  midnight,
  petits,
  press,
  quickAdd,
  strawberry,
  summary,
  hydrated,
} from "./helpers";
import { chooseProduct, chooseStatus, inventoryRow, signInForTest, statusControl } from "./inventory";

/*
 * Inventory's list and Status. These change the catalogue, so they run last, one project at a
 * time, each from the starting data (see playwright.config.ts). Every journey signs in for real.
 */
test.describe.configure({ mode: "serial" });

test.beforeEach(resetDatabase);
test.afterAll(async () => {
  await resetDatabase();
  await closeDatabase();
});

/** Wait for the storefront page's link prefetches, so none is still rebuilding a page when its data changes. */
const settle = (page: import("@playwright/test").Page) => page.waitForLoadState("networkidle");

test.describe("Searching Products", () => {
  test("narrows the list as the Admin types, Hidden Products included", async ({ page }, testInfo) => {
    await setProductStatus(midnight.slug, "hidden");
    await signInForTest(page, testInfo);
    const search = page.getByRole("searchbox", { name: "Search Products" });
    await hydrated(search);
    const products = page.getByRole("main").getByRole("heading", { level: 3 });

    await search.pressSequentially("midni");
    await expect(products).toHaveText([midnight.name]);
    await expect(page.getByRole("button", { name: /^Move/ })).toHaveCount(0);
    await chooseProduct(page, midnight.name);

    await search.fill("bicycle");
    await expect(page.getByRole("status").filter({ hasText: "No Products match “bicycle”." })).toBeVisible();

    await search.fill("");
    await expect(products).toHaveCount(4);
  });
});

test.describe("The Inventory list", () => {
  test("shows both Categories and all four Products in order, with prices and Statuses", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);

    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Signature cakes", "Petits gâteaux"]);
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([
      strawberry.name,
      midnight.name,
      lemon.name,
      petits.name,
    ]);

    // The lowest price, noted as a Sample price (every starting price is one).
    await expect(inventoryRow(page, strawberry.name)).toContainText("From $48");
    await expect(inventoryRow(page, midnight.name)).toContainText("From $52");
    await expect(inventoryRow(page, lemon.name)).toContainText("From $46");
    await expect(inventoryRow(page, petits.name)).toContainText("$28");
    await expect(inventoryRow(page, petits.name)).not.toContainText("From");
    for (const name of [strawberry.name, midnight.name, lemon.name, petits.name]) {
      await expect(inventoryRow(page, name)).toContainText("Sample price");
      await expect(inventoryRow(page, name).getByText("Available", { exact: true })).toBeVisible();
      await chooseProduct(page, name);
      await expect(statusControl(page, name).getByRole("button", { name: "Available", pressed: true })).toBeVisible();
    }
  });

  test("works at phone width: no sideways scroll and Status buttons at least 44px tall", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await chooseProduct(page, midnight.name);
    for (const button of await statusControl(page, midnight.name).getByRole("button").all()) {
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("Changing a Status", () => {
  test("Sold out shows the badge, disables Add to bag, and makes a Bag line unavailable", async ({ page, isMobile }, testInfo) => {
    await signInForTest(page, testInfo);

    // A customer already has Midnight Chocolate in their Bag.
    await page.goto("/");
    await quickAdd(page, midnight.name, isMobile);
    await expect(headerBag(page, 1)).toBeVisible();
    await settle(page);

    await page.goto("/admin/inventory");
    await chooseStatus(page, midnight.name, "Sold out");

    await page.goto("/");
    const midnightCard = card(page, midnight.name);
    await expect(midnightCard.getByText("Sold out", { exact: true }).first()).toBeVisible();
    if (isMobile) {
      await expect(midnightCard.getByRole("button", { name: `${midnight.name} is sold out` })).toBeDisabled();
    } else {
      await expect(midnightCard.getByRole("button", { name: "Sold out" })).toBeDisabled();
    }

    await page.goto(`/shop/${midnight.slug}`);
    await expect(page.getByRole("button", { name: "Sold out" })).toBeDisabled();
    await expect(addToBagButton(page)).toHaveCount(0);

    await page.goto("/bag");
    const line = bagLine(page, midnight.name);
    await expect(line).toContainText("No longer available");
    await expect(summary(page)).toContainText(/Total\s*\$0/);
  });

  test("Hidden removes the Product from the grid, the related list, the hero and its address", async ({ page, isMobile }, testInfo) => {
    await signInForTest(page, testInfo);
    await page.goto("/admin/inventory");
    await chooseStatus(page, midnight.name, "Hidden");

    await page.goto("/");
    await expect(gridNames(page)).toHaveText([strawberry.name, lemon.name, petits.name]);

    const response = await page.goto(`/shop/${midnight.slug}`);
    expect(response?.status()).toBe(404);

    await page.goto(`/shop/${strawberry.slug}`);
    const related = page.getByRole("region", { name: /also love/ });
    await expect(related).toBeVisible();
    await expect(related).not.toContainText(midnight.name);

    if (!isMobile) {
      await page.goto("/");
      await page.getByRole("button", { name: "Next cake" }).click();
      await expect(page.getByRole("link", { name: `View ${lemon.name}` })).toBeVisible();
      await expect(page.getByRole("link", { name: `View ${midnight.name}` })).toHaveCount(0);
    }

    // Inventory still lists it, so it can be brought back.
    await page.goto("/admin/inventory");
    await chooseProduct(page, midnight.name);
    await expect(statusControl(page, midnight.name).getByRole("button", { name: "Hidden", pressed: true })).toBeVisible();
  });

  test("back to Available brings everything back", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await page.goto("/admin/inventory");
    await chooseStatus(page, midnight.name, "Hidden");

    await page.goto("/");
    await expect(gridNames(page)).toHaveCount(3);
    await settle(page);

    await page.goto("/admin/inventory");
    await chooseStatus(page, midnight.name, "Available");

    await page.goto("/");
    await expect(gridNames(page)).toHaveText([strawberry.name, midnight.name, lemon.name, petits.name]);
    const response = await page.goto(`/shop/${midnight.slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: midnight.name })).toBeVisible();
    await expect(addToBagButton(page)).toBeEnabled();
  });

  test("a signed-out Status change is refused, because the action checks the session too", async ({ page }, testInfo) => {
    const address = await signInForTest(page, testInfo);
    await page.goto("/admin/inventory");
    await chooseProduct(page, midnight.name);

    // The Admin is taken off the list while the page is still open: the page has no say now, only the action does.
    await removeAdmin(address);
    await press(statusControl(page, midnight.name).getByRole("button", { name: "Sold out" }));

    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    expect(await productStatus(midnight.slug)).toBe("available");
    await addAdmin(address);
  });

  test("a Status change with no session at all is refused too", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    // No link prefetches here: the proxy renews the session cookies on every response, so one
    // answering after they are cleared would put the session straight back.
    await page.route("**/*", (route) =>
      route.request().headers()["next-router-prefetch"] ? route.abort() : route.fallback(),
    );
    await page.goto("/admin/inventory");
    await chooseProduct(page, midnight.name);

    // The session is gone (cleared cookies, another device signing out) while the page stays open.
    await page.context().clearCookies();
    await press(statusControl(page, midnight.name).getByRole("button", { name: "Hidden" }));

    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    expect(await productStatus(midnight.slug)).toBe("available");
  });
});
