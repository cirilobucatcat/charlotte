import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, resetDatabase } from "./db";
import { card, gridNames, hydrated, petits, press, strawberry, change, settle } from "./helpers";
import { chooseProduct, groupFields, openEditor, saveChanges, signInForTest, sizeFields, statusControl, openAdmin } from "./inventory";
import { addPhoto, choosePhoto, photoRow, solidPng } from "./photos";

/*
 * New Products, Duplicate and photos. These change the catalogue and the photo bucket, so they run
 * last, one project at a time, each from the starting data (see playwright.config.ts). Every
 * journey signs in for real.
 */
test.describe.configure({ mode: "serial" });

// The next test resets the database: let what this one asked for be answered first.
test.afterEach(({ page }) => settle(page));
test.beforeEach(resetDatabase);
test.afterAll(async () => {
  await resetDatabase();
  await closeDatabase();
});

const cupcakes = "Vanilla Cupcakes";
const pink = { name: "cupcakes.png", mimeType: "image/png", buffer: solidPng(237, 150, 215) };

/** The Status control on the edit page (the list's one is named after the Product). */
const formStatus = (page: Page) => page.getByRole("group", { name: "Status", exact: true });

/** Create a Product from Inventory's "New Product" page and wait for its edit form. */
async function createProduct(page: Page, name: string, category: string) {
  await openAdmin(page);
  await page.getByRole("link", { name: "New Product" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New Product" })).toBeVisible();
  await hydrated(page.getByRole("button", { name: "Create Product" }));
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Category").selectOption({ label: category });
  await change(page, page.getByRole("button", { name: "Create Product" }));
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await hydrated(page.getByRole("button", { name: "Save changes" }));
}

test.describe("The edit page's arch previews", () => {
  test("draw the built-in artwork on the chosen Tint, and say so when there is nothing to show", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, strawberry.name);
    const previews = page.getByRole("complementary", { name: "Details" }).getByRole("figure");
    await expect(previews).toHaveText(["Card", "Product page"]);
    for (const preview of await previews.all()) await expect(preview.locator("svg")).toBeVisible();

    await press(page.getByRole("group", { name: "Tint" }).getByText("Lemon"));
    for (const preview of await previews.all()) {
      await expect(preview.locator("div").first()).toHaveCSS("background-color", "rgb(248, 240, 225)");
    }

    await createProduct(page, cupcakes, "Petits gâteaux");
    await expect(previews.filter({ visible: true })).toContainText(["No photo yet", "No photo yet"]);
    await expect(previews.filter({ visible: true }).locator("svg")).toHaveCount(0);
  });
});

test.describe("A new Product", () => {
  test("starts Hidden, needs a photo, and then appears on a site built before it existed", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await createProduct(page, cupcakes, "Petits gâteaux");

    // Its address is made from its name, and it starts Hidden.
    await expect(page.getByText("/shop/vanilla-cupcakes")).toBeVisible();
    await expect(formStatus(page).getByRole("button", { name: "Hidden", pressed: true })).toBeVisible();

    // So customers cannot see it.
    await page.goto("/");
    await expect(gridNames(page)).not.toContainText([cupcakes]);
    const hidden = await page.goto("/shop/vanilla-cupcakes");
    expect(hidden?.status()).toBe(404);

    // Setting it Available without a photo is refused, and says why.
    await openAdmin(page);
    await chooseProduct(page, cupcakes);
    await change(page, statusControl(page, cupcakes).getByRole("button", { name: "Available" }));
    await expect(
      page.getByRole("alert").filter({ hasText: "Add a photo before this Product can be Available or Sold out." }),
    ).toBeVisible();
    await expect(statusControl(page, cupcakes).getByRole("button", { name: "Hidden", pressed: true })).toBeVisible();

    // A photo and a Size, and then it can be set Available.
    await openEditor(page, cupcakes);
    await addPhoto(page, 1, pink);
    await press(page.getByRole("button", { name: "Add a Size" }));
    const size = sizeFields(page, 1);
    await size.getByLabel("Label").fill("Box of six");
    await size.getByLabel("Detail").fill("Six cupcakes");
    await size.getByLabel("Price ($)").fill("24");
    await change(page, formStatus(page).getByRole("button", { name: "Available" }));
    await saveChanges(page);

    // It is in the grid with its photo, and its page renders although the site was built before it existed.
    await page.goto("/");
    await expect(gridNames(page)).toContainText([cupcakes]);
    await expect(card(page, cupcakes).getByRole("img", { name: cupcakes })).toBeVisible();
    const shown = await page.goto("/shop/vanilla-cupcakes");
    expect(shown?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: cupcakes })).toBeVisible();
    await expect(page.getByRole("img", { name: cupcakes }).first()).toBeVisible();
  });

  test("with the same name as another gets a -2 address", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await createProduct(page, cupcakes, "Petits gâteaux");
    await expect(page.getByText("/shop/vanilla-cupcakes")).toBeVisible();
    await createProduct(page, cupcakes, "Petits gâteaux");
    await expect(page.getByText("/shop/vanilla-cupcakes-2")).toBeVisible();
  });

  test("needs a name", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openAdmin(page, "/admin/inventory/new");
    await hydrated(page.getByRole("button", { name: "Create Product" }));
    await change(page, page.getByRole("button", { name: "Create Product" }));
    const name = page.getByLabel("Name", { exact: true });
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Enter a name.");
  });
});

test.describe("Duplicate", () => {
  test("copies the Sizes and Choice groups into a Hidden Product with its own address, and no photos", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, strawberry.name);
    await change(page, page.getByRole("button", { name: "Duplicate" }));

    await expect(page.getByRole("heading", { level: 1, name: `${strawberry.name} (copy)` })).toBeVisible();
    await hydrated(page.getByRole("button", { name: "Save changes" }));
    await expect(page.getByText(`/shop/${strawberry.slug}-copy`)).toBeVisible();
    await expect(formStatus(page).getByRole("button", { name: "Hidden", pressed: true })).toBeVisible();

    await expect(sizeFields(page, 1).getByLabel("Label")).toHaveValue("6″");
    await expect(sizeFields(page, 3).getByLabel("Label")).toHaveValue("10″");
    await expect(sizeFields(page, 4)).toHaveCount(0);
    await expect(groupFields(page, 1).getByLabel("Group name")).toHaveValue("Sponge");
    await expect(photoRow(page, 1)).toHaveCount(0);

    // The original is untouched and still for sale; the copy is not.
    await page.goto("/");
    await expect(gridNames(page)).toContainText([strawberry.name]);
    await expect(gridNames(page)).not.toContainText([`${strawberry.name} (copy)`]);
  });
});

test.describe("Photos", () => {
  test("a file over 5 MB and a GIF are both refused with an error", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, petits.name);

    await choosePhoto(page, { name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(6 * 1024 * 1024, 1) });
    await expect(page.getByRole("alert").filter({ hasText: "Use a photo of 5 MB or less." })).toBeVisible();

    await choosePhoto(page, { name: "moving.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await expect(page.getByRole("alert").filter({ hasText: "Use a JPEG, PNG or WebP photo." })).toBeVisible();

    await expect(photoRow(page, 1)).toHaveCount(0);
  });

  test("the first photo is the main one: moving another to the front changes the card and the product page", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, strawberry.name);

    await addPhoto(page, 1, { name: "front.png", mimeType: "image/png", buffer: solidPng(237, 150, 215) });
    // Exact: the row's "Save alt text for photo 1" button would otherwise match too.
    await photoRow(page, 1).getByLabel("Alt text for photo 1", { exact: true }).fill("The whole cake");
    await change(page, photoRow(page, 1).getByRole("button", { name: "Save alt text for photo 1" }));
    await expect(page.getByRole("status").filter({ hasText: "Alt text for photo 1 saved." })).toBeVisible();

    await addPhoto(page, 2, { name: "slice.png", mimeType: "image/png", buffer: solidPng(120, 160, 90) });
    await photoRow(page, 2).getByLabel("Alt text for photo 2", { exact: true }).fill("A slice of the cake");
    await change(page, photoRow(page, 2).getByRole("button", { name: "Save alt text for photo 2" }));
    await expect(page.getByRole("status").filter({ hasText: "Alt text for photo 2 saved." })).toBeVisible();

    await page.goto("/");
    await expect(card(page, strawberry.name).getByRole("img", { name: "The whole cake" })).toBeVisible();

    await openEditor(page, strawberry.name);
    await change(page, page.getByRole("button", { name: "Move photo 2 earlier" }));
    await expect(photoRow(page, 1).getByLabel("Alt text for photo 1", { exact: true })).toHaveValue("A slice of the cake");

    await page.goto("/");
    await expect(card(page, strawberry.name).getByRole("img", { name: "A slice of the cake" })).toBeVisible();
    await page.goto(`/shop/${strawberry.slug}`);
    await expect(page.getByRole("img", { name: "A slice of the cake" }).first()).toBeVisible();
  });

  test("removing a photo takes it away, and at most four are allowed", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, petits.name);

    for (const n of [1, 2, 3, 4]) {
      await addPhoto(page, n, { name: `p${n}.png`, mimeType: "image/png", buffer: solidPng(n * 40, 100, 150) });
    }
    await expect(page.getByLabel("Add a photo")).toHaveCount(0);
    await expect(page.getByText("This Product has 4 photos.")).toBeVisible();

    await change(page, page.getByRole("button", { name: "Remove photo 4" }));
    await expect(photoRow(page, 4)).toHaveCount(0);
    await expect(page.getByLabel("Add a photo")).toBeAttached();
  });

  test("the form does not scroll sideways on a phone", async ({ page, isMobile }, testInfo) => {
    test.skip(!isMobile, "Phone project only");
    await signInForTest(page, testInfo);
    await openEditor(page, petits.name);
    await addPhoto(page, 1, pink);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
