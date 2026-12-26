import type { Page } from "@playwright/test";
import { chooseFirstTime, fulfilment, headerBag, midnight, press, quickAdd, summary } from "./helpers";

/* Buying with Stripe's test cards, in Stripe's own card fields. Needs test keys and a network. */

export const HAS_STRIPE_KEYS = !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY);
export const PAYS = "4242 4242 4242 4242";

const cardFrame = (page: Page) => page.frameLocator('iframe[title="Secure payment input frame"]').first();

export async function fillCard(page: Page, number: string) {
  const frame = cardFrame(page);
  await frame.getByPlaceholder("1234 1234 1234 1234").fill(number);
  await frame.getByPlaceholder("MM / YY").fill("12 / 34");
  await frame.getByPlaceholder("CVC").fill("123");
  // Asked for in some countries only.
  const postcode = frame.getByRole("textbox", { name: /zip|postal/i });
  if (await postcode.count()) await postcode.fill("12345");
}

/** One Midnight Chocolate (6″, $52) in the Bag, then on to checkout with everything filled in. */
export async function atCheckout(page: Page, isMobile: boolean, how: "Collection" | "Delivery" = "Collection") {
  await page.goto("/");
  await quickAdd(page, midnight.name, isMobile);
  await headerBag(page, 1).click();
  if (how === "Delivery") await press(fulfilment(page, "Delivery"));
  await press(summary(page).getByRole("link", { name: "Checkout" }));
  await press(page.getByRole("button", { name: "Fill with sample details" }));
  await chooseFirstTime(page);
}

export const payButton = (page: Page) => page.getByRole("button", { name: /^Pay/ });
