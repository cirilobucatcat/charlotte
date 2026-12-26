import { expect, test, type Locator, type Page } from "@playwright/test";
import { press } from "./helpers";

/** Every link in `region` answers, and every "#anchor" in one is on the page it names. */
async function expectLinksToLead(page: Page, region: Locator) {
  const hrefs = await region.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of new Set(hrefs)) {
    const [path, anchor] = href.split("#");
    expect(href, "a link to nowhere").not.toBe("#");
    const response = await page.request.get(path || "/");
    expect(response.status(), href).toBe(200);
    if (anchor) expect(await response.text(), href).toContain(`id="${anchor}"`);
  }
}

test.describe("Nothing is a dead end", () => {
  test("every link and button in the header, footer and tab bar leads somewhere", async ({ page, isMobile }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /account|saved|favourites/i })).toHaveCount(0);

    await expectLinksToLead(page, page.getByRole("banner"));
    await expectLinksToLead(page, page.getByRole("contentinfo"));
    await expect(page.getByRole("contentinfo").getByRole("button")).toHaveCount(0);

    const bar = isMobile ? page.getByRole("navigation", { name: "App" }) : page.getByRole("banner");
    if (isMobile) await expectLinksToLead(page, bar);
    // Below 860px the header's one other button opens the menu; Search opens the search.
    await expect(bar.getByRole("button")).toHaveCount(1);
    await press(bar.getByRole("button", { name: "Search" }));
    await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible();
    await page.getByRole("button", { name: "Close search" }).click();

    if (isMobile) {
      await expect(page.getByRole("banner").getByRole("button")).toHaveCount(1);
      await press(page.getByRole("button", { name: "Menu", exact: true }));
      await expectLinksToLead(page, page.getByRole("dialog", { name: "Menu" }));
    }
  });

  test("each Care link opens its own page, and no placeholder is left", async ({ page }) => {
    const care = [
      ["Delivery & collection", "Delivery and collection"],
      ["Allergens", "About allergens"],
      ["FAQ", "Common questions"],
      ["Contact", "Get in touch"],
    ];
    for (const [link, heading] of care) {
      await page.goto("/");
      await press(page.getByRole("contentinfo").getByRole("link", { name: link, exact: true }));
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.locator("body")).not.toContainText(/\[[A-Z]/);
    }
    await page.goto("/shop/strawberry-charlotte");
    await expect(page.locator("body")).not.toContainText(/\[[A-Z]/);
    await expect(page.getByRole("contentinfo")).toContainText("Tuesday to Sunday, 10:00 to 18:00");
  });
});
