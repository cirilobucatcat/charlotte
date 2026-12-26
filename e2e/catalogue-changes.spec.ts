import { expect, test } from "@playwright/test";
import { closeDatabase, resetDatabase, setCategoryHidden, setProductStatus } from "./db";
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
} from "./helpers";

/*
 * These journeys change the catalogue in the database, so they run on their own,
 * one at a time, after every other journey (see playwright.config.ts), and each
 * starts from the starting data.
 */
test.describe.configure({ mode: "serial" });

test.beforeEach(resetDatabase);
test.afterAll(async () => {
  await resetDatabase();
  await closeDatabase();
});

test.describe("A Hidden Product", () => {
  test("disappears from the grid, the hero and its URL, and its Bag line becomes unavailable", async ({
    page,
    isMobile,
  }) => {
    // A customer already has it in their Bag.
    await page.goto("/");
    await quickAdd(page, midnight.name, isMobile);
    await expect(headerBag(page, 1)).toBeVisible();

    // Let the page's link prefetches finish first: one still regenerating a page while the
    // catalogue is refreshed could store its old result as if it were new.
    await page.waitForLoadState("networkidle");
    await setProductStatus(midnight.slug, "hidden");

    await page.goto("/");
    await expect(gridNames(page)).toHaveText([strawberry.name, lemon.name, petits.name]);

    const response = await page.goto(`/shop/${midnight.slug}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();

    // Its hero slide is gone: after Strawberry Charlotte comes Lemon Lavender.
    if (!isMobile) {
      await page.goto("/");
      await expect(page.getByRole("link", { name: `View ${strawberry.name}` })).toBeVisible();
      await page.getByRole("button", { name: "Next cake" }).click();
      await expect(page.getByRole("link", { name: `View ${lemon.name}` })).toBeVisible();
      await expect(page.getByRole("link", { name: `View ${midnight.name}` })).toHaveCount(0);
    }

    // The Bag line is still there, but unavailable and outside the total.
    await page.goto("/bag");
    const line = bagLine(page, midnight.name);
    await expect(line).toHaveCount(1);
    await expect(line).toContainText("No longer available");
    await expect(line.getByRole("group", { name: /^Quantity/ })).toHaveCount(0);
    await expect(summary(page)).toContainText(/Total\s*\$0/);
    await expect(summary(page).getByRole("button", { name: "Checkout" })).toBeDisabled();

    await page.getByRole("button", { name: `Remove ${midnight.name}` }).click();
    await expect(bagLine(page, midnight.name)).toHaveCount(0);
  });
});

test.describe("Searching the shop", () => {
  test("a Hidden Product cannot be found, and a Sold out one is marked", async ({ page, isMobile }) => {
    await setProductStatus(midnight.slug, "hidden");
    await setProductStatus(lemon.slug, "sold-out");

    await page.goto("/");
    // Not in the page at all, so not in the search data either.
    for (const hidden of [midnight.name, midnight.slug, "morello"]) expect(await page.content()).not.toContain(hidden);

    const bar = isMobile ? page.getByRole("navigation", { name: "App" }) : page.getByRole("banner");
    await press(bar.getByRole("button", { name: "Search" }));
    const dialog = page.getByRole("dialog", { name: "Search" });
    const field = dialog.getByRole("searchbox", { name: "Search the shop" });

    for (const query of ["midnight", "morello"]) {
      await field.fill(query);
      await expect(dialog.getByRole("status")).toContainText("Nothing found");
      await expect(dialog.getByRole("listitem")).toHaveCount(0);
    }
    await field.fill("lemon");
    await expect(dialog.getByRole("link", { name: new RegExp(lemon.name) })).toContainText("Sold out");
  });

  test("a Product in a hidden Category cannot be found either", async ({ page }) => {
    await setCategoryHidden("Petits gâteaux", true);
    await page.goto("/");
    for (const hidden of [petits.name, petits.slug, "rosewater"]) expect(await page.content()).not.toContain(hidden);
  });
});

test.describe("A Sold out Product", () => {
  test("shows the Sold out badge and cannot be added to the Bag", async ({ page, isMobile }) => {
    await setProductStatus(strawberry.slug, "sold-out");

    await page.goto("/");
    const strawberryCard = card(page, strawberry.name);
    await expect(strawberryCard.getByText("Sold out", { exact: true }).first()).toBeVisible();
    // The usual "Signature" badge gives way to it.
    await expect(strawberryCard.getByText("Signature", { exact: true })).toHaveCount(0);

    if (isMobile) {
      await expect(strawberryCard.getByRole("button", { name: `${strawberry.name} is sold out` })).toBeDisabled();
    } else {
      await expect(strawberryCard.getByRole("button", { name: "Sold out" })).toBeDisabled();
    }

    await page.goto(`/shop/${strawberry.slug}`);
    await expect(page.getByRole("button", { name: "Sold out" })).toBeDisabled();
    await expect(addToBagButton(page)).toHaveCount(0);
  });
});
