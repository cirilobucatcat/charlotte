import { expect, test } from "@playwright/test";
import { approvedAddress, neutralMessage, requestSignInLink, seededAdmin, signIn } from "./admin";
import { removeAdmin } from "./db";
import { mailboxSnapshot, newMessages } from "./mailbox";

test.describe("Admin sign-in", () => {
  test("a signed-out visit to Inventory is sent to sign-in", async ({ page }) => {
    await page.goto("/admin/inventory");
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();

    // /admin itself leads to Inventory, and from there to sign-in.
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  });

  test("the emailed link signs an approved address in to Inventory, and the session can be saved", async ({
    page,
    isMobile,
  }, testInfo) => {
    // Desktop uses the seeded test Admin; the phone project has its own, so the two never wait on the same mailbox.
    const address = isMobile ? await approvedAddress(testInfo, "admin") : seededAdmin;
    await signIn(page, address);

    await expect(page.getByText(address)).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

    // Later Inventory journeys start from this with `test.use({ storageState })`.
    await page.context().storageState({ path: `e2e/.auth/admin-${testInfo.project.name}.json` });
  });

  test("an unapproved address gets the same message, and no email arrives", async ({ page }) => {
    const address = "stranger@example.test";
    const before = await mailboxSnapshot(address);

    await requestSignInLink(page, address);
    await expect(page.getByText(neutralMessage)).toBeVisible();

    // The server has answered, so any email would be in the mailbox by now.
    await page.waitForTimeout(1000);
    expect(await newMessages(address, before)).toHaveLength(0);
  });

  test("an invalid email shows the error state", async ({ page }) => {
    await requestSignInLink(page, "not-an-email");

    const field = page.getByLabel("Email address");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription("Enter a valid email address.");
    await expect(page.getByRole("alert").filter({ hasText: "Enter a valid email address." })).toBeVisible();
    await expect(page.getByText(neutralMessage)).toBeHidden();
    // What was typed stays, so it can be corrected.
    await expect(field).toHaveValue("not-an-email");
  });

  test("an empty email asks for an address", async ({ page }) => {
    await page.goto("/admin/sign-in");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    const send = page.getByRole("button", { name: "Send sign-in link" });
    await expect(send).toBeVisible();
    await send.click();

    await expect(page.getByLabel("Email address")).toHaveAccessibleDescription("Enter your email address.");
  });

  test("Sign out returns to sign-in, and Inventory is closed again", async ({ page }, testInfo) => {
    await signIn(page, await approvedAddress(testInfo, "signout"));

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in$/);

    await page.goto("/admin/inventory");
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  });

  test("a session is not enough: a signed-in address that is no longer approved is turned away", async ({
    page,
  }, testInfo) => {
    const address = await approvedAddress(testInfo, "removed");
    await signIn(page, address);

    await removeAdmin(address);
    await page.goto("/admin/inventory");
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await expect(page.getByText(address)).toBeHidden();
  });
});

test.describe("Layouts", () => {
  test("storefront pages show the header, footer and tab bar", async ({ page, isMobile }) => {
    for (const path of ["/", "/bag"]) {
      await page.goto(path);
      await expect(page.getByRole("banner").getByRole("link", { name: "Charlotte" })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
      // The tab bar is fixed to the bottom of phone screens only.
      if (isMobile) await expect(page.getByRole("navigation", { name: "App" })).toBeVisible();
      else await expect(page.getByRole("navigation", { name: "App" })).toBeHidden();
    }
  });

  test("admin pages show none of them", async ({ page }) => {
    await page.goto("/admin/sign-in");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();

    await expect(page.getByRole("link", { name: "Charlotte's admin" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Charlotte", exact: true })).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Skip to content" })).toHaveCount(0);
  });

  test("admin pages are kept out of search engines", async ({ page }) => {
    await page.goto("/admin/sign-in");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
