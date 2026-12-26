import { expect, test, type Page } from "@playwright/test";
import { midnight, petits, press } from "./helpers";

const searchDialog = (page: Page) => page.getByRole("dialog", { name: "Search" });

/** The Search button: in the header from 768px, in the tab bar below it. */
const openSearch = async (page: Page, isMobile: boolean) => {
  const bar = isMobile ? page.getByRole("navigation", { name: "App" }) : page.getByRole("banner");
  await press(bar.getByRole("button", { name: "Search" }));
  await expect(searchDialog(page)).toBeVisible();
  return searchDialog(page);
};

test.describe("Searching the shop", () => {
  test("search for an ingredient and open the Product it finds", async ({ page, isMobile }) => {
    await page.goto("/");
    const dialog = await openSearch(page, isMobile);
    const field = dialog.getByRole("searchbox", { name: "Search the shop" });
    await expect(field).toBeFocused();

    await field.pressSequentially("morello");
    await expect(dialog.getByRole("status")).toHaveText("1 result");
    await expect(dialog.getByRole("listitem")).toHaveCount(1);

    // By keyboard alone: on to the result, and open it.
    await field.press("Enter");
    await expect(dialog.getByRole("link", { name: new RegExp(midnight.name) })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(`/shop/${midnight.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: midnight.name })).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  test("finds by Category and Tag, and says when nothing matches", async ({ page, isMobile }) => {
    await page.goto("/bag");
    const dialog = await openSearch(page, isMobile);
    const field = dialog.getByRole("searchbox", { name: "Search the shop" });

    for (const query of ["petits", "gift box"]) {
      await field.fill(query);
      await expect(dialog.getByRole("link", { name: new RegExp(petits.name) })).toBeVisible();
      await expect(dialog.getByRole("listitem")).toHaveCount(1);
    }

    await field.fill("bicycle");
    await expect(dialog.getByRole("status")).toHaveText("Nothing found. Try an ingredient or an occasion.");
    await expect(dialog.getByRole("listitem")).toHaveCount(0);

    await press(dialog.getByRole("button", { name: "Close search" }));
    await expect(dialog).toBeHidden();
  });
});
