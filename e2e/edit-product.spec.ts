import { expect, test, type Page } from "@playwright/test";
import { closeDatabase, resetDatabase } from "./db";
import { addToBagButton, bagLine, chooseOptions, gridNames, hydrated, midnight, petits, press, strawberry, summary } from "./helpers";
import { groupFields, openEditor, saveChanges, signInForTest, sizeFields } from "./inventory";

/*
 * Editing a Product from Inventory. These change the catalogue, so they run last, one project at
 * a time, each from the starting data (see playwright.config.ts). Every journey signs in for real.
 */
test.describe.configure({ mode: "serial" });

test.beforeEach(resetDatabase);
test.afterAll(async () => {
  await resetDatabase();
  await closeDatabase();
});

/** Put a Strawberry Charlotte (6″ and Vanilla chiffon unless told otherwise) in the Bag from its page. */
async function bagWithStrawberry(page: Page, size?: string) {
  await page.goto(`/shop/${strawberry.slug}`);
  if (size) await chooseOptions(page, { size });
  await press(addToBagButton(page));
  await expect(page.getByRole("status").filter({ hasText: "Added to your bag" })).toBeVisible();
  // Let the page's link prefetches finish, so none is rebuilding a page when its data changes.
  await page.waitForLoadState("networkidle");
}

test.describe("Editing a Product", () => {
  test("a new price shows on the product page and in an existing Bag line, and the total follows", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await bagWithStrawberry(page, "8″");

    await openEditor(page, strawberry.name);
    await sizeFields(page, 2).getByLabel("Price ($)").fill("66.50");
    await saveChanges(page);

    await page.goto(`/shop/${strawberry.slug}`);
    const sizes = page.getByRole("group", { name: "Size" });
    await press(sizes.getByRole("button", { name: /^8″/ }));
    await expect(addToBagButton(page)).toHaveAccessibleName("Add to bag $66.50");
    // The big price under the name. Size cards show no price.
    await expect(page.getByText("$66.50", { exact: true }).filter({ visible: true }).first()).toBeVisible();

    await page.goto("/bag");
    await expect(bagLine(page, strawberry.name)).toContainText("$66.50");
    await expect(summary(page)).toContainText(/Total\s*\$66\.50/);
  });

  test("renaming a Product changes its name on the shop and leaves its address alone", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, midnight.name);

    await expect(page.getByText(`/shop/${midnight.slug}`)).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill("Midnight Mocha");
    await saveChanges(page);
    await expect(page.getByText(`/shop/${midnight.slug}`)).toBeVisible();

    await page.goto("/");
    await expect(gridNames(page)).toContainText(["Midnight Mocha"]);
    const response = await page.goto(`/shop/${midnight.slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Midnight Mocha" })).toBeVisible();
  });

  test("a new Choice group appears on the product page and a new Bag line shows both choices", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, strawberry.name);

    await press(page.getByRole("button", { name: "Add a Choice group" }));
    const group = groupFields(page, 2);
    await group.getByLabel("Group name").fill("Frosting");
    await group.getByLabel("Option 1", { exact: true }).fill("Buttercream");
    await group.getByLabel("Option 2", { exact: true }).fill("Chantilly");
    await saveChanges(page);

    await page.goto(`/shop/${strawberry.slug}`);
    const frosting = page.getByRole("group", { name: "Frosting" });
    await expect(frosting.getByRole("button", { name: "Buttercream", pressed: true })).toBeVisible();
    await expect(frosting.getByRole("button", { name: "Chantilly" })).toBeVisible();

    await press(addToBagButton(page));
    await page.goto("/bag");
    await expect(bagLine(page, strawberry.name)).toContainText("6″ · Vanilla chiffon · Buttercream");
  });

  test("removing a Size makes a Bag line that used it unavailable", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await bagWithStrawberry(page);

    await openEditor(page, strawberry.name);
    await press(page.getByRole("button", { name: "Remove Size 1" }));
    await saveChanges(page);
    await expect(sizeFields(page, 3)).toHaveCount(0);

    await page.goto("/bag");
    const line = bagLine(page, strawberry.name);
    await expect(line).toContainText("No longer available");
    await expect(line.getByRole("group", { name: /^Quantity/ })).toHaveCount(0);
    await expect(summary(page)).toContainText(/Total\s*\$0/);
  });

  test("renaming a Size keeps a Bag line available and shows the new label", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await bagWithStrawberry(page);

    await openEditor(page, strawberry.name);
    await sizeFields(page, 1).getByLabel("Label").fill("Six inch");
    await saveChanges(page);

    await page.goto("/bag");
    const line = bagLine(page, strawberry.name);
    await expect(line).toContainText("Six inch");
    await expect(line).not.toContainText("No longer available");
    await expect(line.getByRole("group", { name: /^Quantity/ })).toBeVisible();
  });

  test("turning off Allows a Message removes the Message field from the product page", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await page.goto(`/shop/${strawberry.slug}`);
    await expect(page.getByLabel("Message on the cake")).toBeVisible();

    await openEditor(page, strawberry.name);
    // The checkbox is visually hidden behind its drawn track, so click the label, as a person does.
    const allowsMessage = page.getByRole("switch", { name: "Allows a Message" });
    await expect(allowsMessage).toBeChecked();
    await page.getByText("Allows a Message", { exact: true }).click();
    await expect(allowsMessage).not.toBeChecked();
    await saveChanges(page);

    await page.goto(`/shop/${strawberry.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: strawberry.name })).toBeVisible();
    await expect(page.getByLabel("Message on the cake")).toHaveCount(0);
  });

  test("an empty name shows the field error and saves nothing", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, petits.name);

    const name = page.getByLabel("Name", { exact: true });
    await name.fill("");
    await page.getByLabel("Notes", { exact: true }).fill("Changed notes");
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Enter a name.");
    // A summary at the top says what to fix, with a link to the field.
    await expect(page.getByRole("alert").filter({ hasText: "1 thing to fix" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Name", exact: true })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveCount(0);
    // What was typed stays.
    await expect(page.getByLabel("Notes", { exact: true })).toHaveValue("Changed notes");

    // Nothing reached the shop.
    await page.goto(`/shop/${petits.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: petits.name })).toBeVisible();
    await expect(page.getByText("Changed notes")).toHaveCount(0);
  });

  test("a Choice group needs two Options, and says so next to the group", async ({ page }, testInfo) => {
    await signInForTest(page, testInfo);
    await openEditor(page, strawberry.name);

    await press(page.getByRole("button", { name: "Remove Choice group 1 Option 3" }));
    await press(page.getByRole("button", { name: "Remove Choice group 1 Option 2" }));
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect(groupFields(page, 1)).toContainText("Add at least two Options.");
    await hydrated(page.getByRole("button", { name: "Save changes" }));
  });

  test("the form does not scroll sideways on a phone", async ({ page, isMobile }, testInfo) => {
    test.skip(!isMobile, "Phone project only");
    await signInForTest(page, testInfo);
    await openEditor(page, strawberry.name);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
