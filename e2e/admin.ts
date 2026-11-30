import { expect, type Page, type TestInfo } from "@playwright/test";
import { addAdmin } from "./db";
import { hydrated } from "./helpers";
import { mailboxSnapshot, waitForSignInLink } from "./mailbox";

/** What the sign-in form says after any valid address, approved or not. */
export const neutralMessage = "If that address is approved, a sign-in link is on its way";

/** The seeded test Admin (supabase/seed.sql). */
export const seededAdmin = "admin@example.test";

/**
 * An approved address of this test's own. Journeys that run in both projects at once must not
 * share an address: each sign-in link is tied to the browser that asked for it, so two tests
 * waiting on the same mailbox could pick up each other's email.
 */
export async function approvedAddress(testInfo: TestInfo, name: string) {
  const address = `${name}-${testInfo.project.name}@example.test`;
  await addAdmin(address);
  return address;
}

/** Type `address` into the sign-in form and send the link. */
export async function requestSignInLink(page: Page, address: string) {
  await page.goto("/admin/sign-in");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  const send = page.getByRole("button", { name: "Send sign-in link" });
  // Wait for hydration without clicking: an empty submit still in flight would reset the form,
  // wiping the address typed below, when its answer arrives.
  await hydrated(send);
  await page.getByLabel("Email address").fill(address);
  await send.click();
}

/**
 * The real thing, end to end: ask for the link, read it from the test mailbox and open it.
 * Ends on the Inventory page.
 */
export async function signIn(page: Page, address: string) {
  const before = await mailboxSnapshot(address);
  await requestSignInLink(page, address);
  await expect(page.getByText(neutralMessage)).toBeVisible();
  await page.goto(await waitForSignInLink(address, before));
  await expect(page).toHaveURL(/\/admin\/inventory$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your Inventory" })).toBeVisible();
}
