import { expect, type Page } from "@playwright/test";
import { hydrated, press } from "./helpers";

/* The Overview and Orders screens of Charlotte's admin, as an Admin uses them. */

/** The right-hand column. */
export const orderDetails = (page: Page) => page.getByRole("complementary", { name: "Details" });

export const orderRow = (page: Page, customer: string) =>
  page.getByRole("list", { name: "Orders", exact: true }).getByRole("listitem").filter({ hasText: customer });

/** Choose a Customer's Order in the list, so its details show on the right. */
export async function chooseOrder(page: Page, customer: string) {
  await press(orderRow(page, customer).getByRole("link"));
  await expect(orderDetails(page)).toContainText(customer);
}

export const stageButton = (page: Page, name: string) => orderDetails(page).getByRole("button", { name, exact: true });

/** Take the next step and wait for the page to show the new stage. */
export async function takeStep(page: Page, button: string, stage: string) {
  await press(stageButton(page, button));
  await expect(orderDetails(page).getByRole("status")).toContainText(`is now ${stage}.`);
}

/** Cancel the chosen Order, through its confirmation step. */
export async function confirmCancel(page: Page) {
  await press(stageButton(page, "Cancel Order"));
  await press(stageButton(page, "Yes, cancel it"));
}

/** The Overview's sales total for one period, such as "All sales". */
export const salesTotal = (page: Page, label: "All sales" | "Last 7 days") => page.getByRole("group", { name: label });

export async function openOverview(page: Page) {
  await page.goto("/admin");
  await expect(salesTotal(page, "All sales")).toBeVisible();
}

export async function openOrders(page: Page) {
  await page.goto("/admin/orders");
  const first = page.getByRole("list", { name: "Orders", exact: true }).getByRole("link").first();
  await hydrated(first);
}
