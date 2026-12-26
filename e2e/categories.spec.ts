import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, resetDatabase, setProductStatus } from "./db";
import { bagLine, filterTabs, gridNames, headerBag, lemon, midnight, petits, press, quickAdd, strawberry } from "./helpers";
import {
  addCategory,
  categoryNames,
  categoryRow,
  chooseProduct,
  inventoryRow,
  openCategories,
  openEditor,
  saveChanges,
  signInForTest,
  statusControl,
} from "./inventory";

/*
 * Categories and ordering in Inventory. These change the catalogue, so they run last, one project
 * at a time, each from the starting data (see playwright.config.ts). Every journey signs in for real.
 */
test.describe.configure({ mode: "serial" });

test.beforeEach(resetDatabase);
test.afterAll(async () => {
  await resetDatabase();
  await closeDatabase();
});

/** Wait for the storefront page's link prefetches, so none is still rebuilding a page when its data changes. */
const settle = (page: Page) => page.waitForLoadState("networkidle");

/** The shop's filters as the current layout shows them. */
const filterLabels = (page: Page) => filterTabs(page).getByRole("button");

test.describe("A new Category", () => {
  test("gets a filter after the existing Categories and before the Tag filters, and shows its Product", async ({ page, isMobile }, testInfo) => {
    await signInForTest(page, testInfo);
    await openCategories(page);
    await addCategory(page, "Cupcakes", "Cupcakes");
    await expect(categoryNames(page)).toHaveText(["Signature cakes", "Petits gâteaux", "Cupcakes"]);

    // Move a Product into it with the edit form.
    await openEditor(page, midnight.name);
    await page.getByLabel("Category", { exact: true }).selectOption({ label: "Cupcakes" });
    await saveChanges(page);

    await page.goto("/");
    await expect(filterLabels(page)).toHaveText(
      isMobile
        ? ["All", "Cakes", "Petits", "Cupcakes", "Weddings", "Gift boxes"]
        : ["All", "Cakes", "Petits", "Cupcakes", "Eggless"],
    );
    // The grid lists Categories in order, then Products: Midnight Chocolate is now last.
    await expect(gridNames(page)).toHaveText([strawberry.name, lemon.name, petits.name, midnight.name]);

    await press(filterTabs(page).getByRole("button", { name: "Cupcakes", exact: true }));
    await expect(gridNames(page)).toHaveText([midnight.name]);
  });

  test("needs a name, and says so beside the field", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openCategories(page);
    await page.getByRole("button", { name: "Add Category" }).click();
    const name = page.getByLabel("Name", { exact: true });
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Enter a name.");
    await expect(categoryNames(page)).toHaveText(["Signature cakes", "Petits gâteaux"]);
  });

  test("can be renamed, and its filter follows", async ({ page, isMobile }, testInfo) => {
    await signInForTest(page, testInfo);
    await openCategories(page);

    await press(page.getByRole("button", { name: "Rename Petits gâteaux" }));
    const form = page.getByRole("form", { name: "Rename Petits gâteaux" });
    await form.getByLabel("Name", { exact: true }).fill("Little cakes");
    await form.getByLabel("Short name").fill("Little");
    await form.getByRole("button", { name: "Save names" }).click();
    await expect(categoryRow(page, "Little cakes")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Little cakes saved." })).toBeVisible();

    await page.goto("/");
    await expect(filterLabels(page)).toHaveText(
      isMobile ? ["All", "Cakes", "Little", "Weddings", "Gift boxes"] : ["All", "Cakes", "Little", "Eggless"],
    );
  });
});

test.describe("Reordering", () => {
  test("Categories: the filter order and the grid order follow", async ({ page, isMobile }, testInfo) => {
    await signInForTest(page, testInfo);
    await openCategories(page);

    await press(page.getByRole("button", { name: "Move Petits gâteaux up" }));
    await expect(categoryNames(page)).toHaveText(["Petits gâteaux", "Signature cakes"]);
    // The first cannot go further up, the last cannot go further down.
    await expect(page.getByRole("button", { name: "Move Petits gâteaux up" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Move Signature cakes down" })).toBeDisabled();

    await page.goto("/");
    await expect(filterLabels(page)).toHaveText(
      isMobile ? ["All", "Petits", "Cakes", "Weddings", "Gift boxes"] : ["All", "Petits", "Cakes", "Eggless"],
    );
    await expect(gridNames(page)).toHaveText([petits.name, strawberry.name, midnight.name, lemon.name]);
  });

  test("Products within a Category: the grid order follows", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await page.goto("/admin/inventory");
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([strawberry.name, midnight.name, lemon.name, petits.name]);

    await press(page.getByRole("button", { name: `Move ${lemon.name} up` }));
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([strawberry.name, lemon.name, midnight.name, petits.name]);
    // A Product moves only within its own Category: the first of a Category cannot go up into another.
    await expect(page.getByRole("button", { name: `Move ${strawberry.name} up` })).toBeDisabled();
    await expect(page.getByRole("button", { name: `Move ${petits.name} up` })).toBeDisabled();
    await expect(page.getByRole("button", { name: `Move ${midnight.name} down` })).toBeDisabled();

    await page.goto("/");
    await expect(gridNames(page)).toHaveText([strawberry.name, lemon.name, midnight.name, petits.name]);
  });
});

test.describe("Hiding a Category", () => {
  test("takes its filter and Products off the shop, 404s their addresses, makes Bag lines unavailable, and showing it restores everything", async ({
    page,
    isMobile,
  }, testInfo) => {
    await signInForTest(page, testInfo);

    // A customer already has Midnight Chocolate in their Bag.
    await page.goto("/");
    await quickAdd(page, midnight.name, isMobile);
    await expect(headerBag(page, 1)).toBeVisible();
    await settle(page);

    await openCategories(page);
    await press(page.getByRole("button", { name: "Hide Signature cakes" }));
    await expect(page.getByRole("button", { name: "Show Signature cakes" })).toBeVisible();
    await expect(categoryRow(page, "Signature cakes")).toContainText("Hidden");

    // Inventory still lists the Products with their own Status, marked as in a hidden Category.
    await page.goto("/admin/inventory");
    await expect(inventoryRow(page, strawberry.name)).toContainText("In a hidden Category");
    await chooseProduct(page, strawberry.name);
    await expect(statusControl(page, strawberry.name).getByRole("button", { name: "Available", pressed: true })).toBeVisible();
    await expect(inventoryRow(page, petits.name)).not.toContainText("In a hidden Category");

    await page.goto("/");
    await expect(filterTabs(page).getByRole("button", { name: "Cakes", exact: true })).toHaveCount(0);
    await expect(gridNames(page)).toHaveText([petits.name]);
    for (const product of [strawberry, midnight, lemon]) {
      const response = await page.goto(`/shop/${product.slug}`);
      expect(response?.status()).toBe(404);
    }

    await page.goto("/bag");
    await expect(bagLine(page, midnight.name)).toContainText("No longer available");

    // Showing it again restores everything, including the Bag line.
    await openCategories(page);
    await press(page.getByRole("button", { name: "Show Signature cakes" }));
    await expect(page.getByRole("button", { name: "Hide Signature cakes" })).toBeVisible();

    await page.goto("/");
    await expect(filterTabs(page).getByRole("button", { name: "Cakes", exact: true })).toBeVisible();
    await expect(gridNames(page)).toHaveText([strawberry.name, midnight.name, lemon.name, petits.name]);
    const back = await page.goto(`/shop/${midnight.slug}`);
    expect(back?.status()).toBe(200);
    await page.goto("/bag");
    // Wait for the Bag to hydrate and show the line before checking it is usable again.
    await expect(bagLine(page, midnight.name)).toBeVisible();
    await expect(bagLine(page, midnight.name)).not.toContainText("No longer available");
  });
});

test.describe("Deleting a Category", () => {
  test("is blocked while Products belong to it, Hidden ones included, and says why", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await setProductStatus(midnight.slug, "hidden");
    await openCategories(page);

    const remove = page.getByRole("button", { name: "Delete Signature cakes" });
    await expect(remove).toBeDisabled();
    await expect(remove).toHaveAccessibleDescription(/It has 3 Products, Hidden ones included\. Move them to another Category first\./);
    await expect(categoryRow(page, "Signature cakes")).toContainText("3 Products");
    await expect(page.getByRole("button", { name: "Delete Petits gâteaux" })).toBeDisabled();
  });

  test("works for an empty Category, after a confirmation", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openCategories(page);
    await addCategory(page, "Cupcakes");

    await press(page.getByRole("button", { name: "Delete Cupcakes" }));
    // Keeping it leaves it alone.
    await page.getByRole("button", { name: "Keep" }).click();
    await expect(categoryRow(page, "Cupcakes")).toBeVisible();

    await press(page.getByRole("button", { name: "Delete Cupcakes" }));
    await press(page.getByRole("button", { name: "Confirm delete Cupcakes" }));
    await expect(categoryNames(page)).toHaveText(["Signature cakes", "Petits gâteaux"]);
  });
});

test("the Categories screen does not scroll sideways on a phone", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "Phone project only");
  await signInForTest(page, testInfo);
  await openCategories(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
