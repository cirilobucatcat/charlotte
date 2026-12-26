import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { closeDatabase, insertOrder } from "./db";
import {
  addToBagButton,
  bagLine,
  chooseFirstTime,
  expectTouchTarget,
  headerBag,
  hydrated,
  midnight,
  press,
  quickAdd,
  strawberry,
  summary,
} from "./helpers";

/*
 * Checkout without a payment: the concept shop notice, the date rules, what checkout says when it
 * has no Stripe test keys, and the confirmation page. Paying is in checkout-payment.spec.ts.
 */
const HAS_STRIPE_KEYS = !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY);
const NOTICE = "Charlotte is a concept shop. No real orders or payments.";

test.afterAll(closeDatabase);

test("every store page says it is a concept shop, and Charlotte's admin does not", async ({ page }) => {
  for (const path of ["/", `/shop/${strawberry.slug}`, "/bag", "/checkout", "/no-such-page"]) {
    await page.goto(path);
    await expect(page.getByText(NOTICE).filter({ visible: true })).toHaveCount(1);
  }
  await page.goto("/admin/sign-in");
  await expect(page.getByText(NOTICE)).toHaveCount(0);
});

test("a Monday and tomorrow cannot be chosen, and the chosen time is kept", async ({ page, isMobile }) => {
  await page.goto("/");
  await quickAdd(page, midnight.name, isMobile);
  await headerBag(page, 1).click();
  const date = page.getByLabel("Date", { exact: true });
  await hydrated(date);
  await expect(date.locator("option")).not.toHaveCount(1);

  const offered = (await date.locator("option").allTextContents()).slice(1);
  const values = await date.locator("option").evaluateAll((all) => all.slice(1).map((o) => (o as HTMLOptionElement).value));
  // Days are counted in the shop's time zone (Asia/Manila).
  const inDays = (days: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + days * 86_400_000));
  expect(offered.some((label) => label.startsWith("Mon"))).toBe(false);
  expect(values).not.toContain(inDays(0));
  expect(values).not.toContain(inDays(1));
  expect(values.every((value) => value >= inDays(2) && value <= inDays(60))).toBe(true);

  await expect(page.getByLabel("Time", { exact: true }).locator("option")).toHaveText([
    "Choose a time",
    "10:00 – 12:00",
    "12:00 – 14:00",
    "14:00 – 16:00",
    "16:00 – 18:00",
  ]);

  const chosen = await chooseFirstTime(page);
  await page.reload();
  await expect(page.getByLabel("Date", { exact: true }).locator("option:checked")).toHaveText(chosen);
  await expect(page.getByLabel("Time", { exact: true }).locator("option:checked")).toHaveText("10:00 – 12:00");
});

test("without Stripe test keys, checkout says it is unavailable and keeps the Bag", async ({ page, isMobile }) => {
  test.skip(HAS_STRIPE_KEYS, "Stripe test keys are set, so checkout is available.");
  await page.goto("/");
  await quickAdd(page, midnight.name, isMobile);
  await headerBag(page, 1).click();
  await press(summary(page).getByRole("link", { name: "Checkout" }));

  await expect(page).toHaveURL("/checkout");
  await expect(page.getByRole("heading", { name: "Checkout is unavailable" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Pay/ })).toHaveCount(0);
  await expectTouchTarget(page.getByRole("link", { name: "Back to your bag" }));
  await expect(headerBag(page, 1)).toBeVisible();
});

test("pages that stream in late load without errors when the Bag has something in it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`/shop/${strawberry.slug}`);
  await press(addToBagButton(page));
  await expect(headerBag(page, 1)).toBeVisible();

  for (const path of ["/checkout", `/order/${"x".repeat(43)}`]) {
    await page.goto(path);
    await expect(headerBag(page, 1)).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  expect(errors).toEqual([]);
});

// The checkout page only draws its form with test keys. Nothing here reaches Stripe's payments.
test.describe("The checkout page", () => {
  test.skip(!HAS_STRIPE_KEYS, "Stripe test keys are not set, so checkout has no form: this journey has not run.");

  test("sums up what is missing, each entry a link to its field", async ({ page, isMobile }) => {
    await page.goto("/");
    await quickAdd(page, midnight.name, isMobile);
    await headerBag(page, 1).click();
    await press(summary(page).getByRole("link", { name: "Checkout" }));
    await press(page.getByRole("button", { name: /^Pay/ }));

    const problems = page.getByRole("alert").filter({ hasText: "to fix before paying" });
    await expect(problems).toContainText("There are 5 things to fix before paying:");
    await expect(problems).toBeFocused();
    await expect(problems.getByRole("link")).toHaveText(["Name", "Email", "Phone", "Date", "Time"]);
    for (const label of ["Name", "Email", "Date"]) {
      const href = await problems.getByRole("link", { name: label }).getAttribute("href");
      await expect(page.locator(href!)).toHaveAccessibleName(label);
    }
  });

  test("shows the Order for a payment already confirmed, even when nothing in the Bag can be bought", async ({ page }) => {
    const token = randomBytes(32).toString("base64url");
    const checkoutId = randomUUID();
    await insertOrder({ token, checkoutId, email: `return-${checkoutId}@example.com` });
    // The device paid and never heard back; what it bought is no longer sold.
    await page.goto("/bag");
    await page.evaluate((id) => {
      const gone = { slug: "gone", name: "Gone", sizeId: "s", options: {}, message: "", qty: 1 };
      window.localStorage.setItem("charlotte:cart:v2", JSON.stringify({ items: [gone] }));
      window.localStorage.setItem("charlotte:checkout", JSON.stringify({ checkoutId: id, lineIds: ["gone|s||"] }));
    }, checkoutId);

    await page.goto("/checkout");

    await expect(page).toHaveURL(`/order/${token}`);
    await expect(page.getByRole("heading", { level: 1, name: "Order confirmed" })).toBeVisible();
    await expect(headerBag(page, 0)).toBeVisible();
  });
});

test.describe("The confirmation page", () => {
  test("shows the Order, and takes what was bought out of the Bag once", async ({ page }) => {
    const token = randomBytes(32).toString("base64url");
    const checkoutId = randomUUID();
    const number = await insertOrder({ token, checkoutId, email: `confirm-${checkoutId}@example.com` });

    await page.goto(`/shop/${strawberry.slug}`);
    await press(addToBagButton(page));
    await expect(headerBag(page, 1)).toBeVisible();
    // This device is the one that paid: it has the checkout pending, with the line it paid for.
    await page.evaluate((id) => {
      const bag = JSON.parse(window.localStorage.getItem("charlotte:cart:v2")!);
      const lineIds = bag.items.map((item: { id: string }) => item.id);
      window.localStorage.setItem("charlotte:checkout", JSON.stringify({ checkoutId: id, lineIds }));
    }, checkoutId);

    await page.goto(`/order/${token}`);

    await expect(page.getByRole("heading", { level: 1, name: "Order confirmed" })).toBeVisible();
    await expect(page.getByRole("main").getByText(`Order ${number}`, { exact: true }).filter({ visible: true })).toBeVisible();
    const lines = page.getByRole("list", { name: "Order lines" });
    await expect(lines).toContainText("1 × Strawberry Charlotte");
    await expect(lines).toContainText("8″ · Dark chocolate · “Happy birthday, Mia”");
    await expect(page.getByRole("main")).toContainText("Tue 15 Jun, 14:00 – 16:00");
    await expect(page.getByRole("main")).toContainText("1 Example Street");
    await expect(page.getByRole("main")).toContainText(/Delivery\s*\$8/);
    await expect(page.getByRole("main")).toContainText(/Total paid\s*\$72/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(headerBag(page, 0)).toBeVisible();
    await expectTouchTarget(page.getByRole("link", { name: "Back to the shop" }).filter({ visible: true }).last());

    // Coming back to it later leaves a newer Bag alone.
    await page.goto(`/shop/${strawberry.slug}`);
    await press(addToBagButton(page));
    await page.goto(`/order/${token}`);
    await expect(page.getByRole("heading", { level: 1, name: "Order confirmed" })).toBeVisible();
    await expect(headerBag(page, 1)).toBeVisible();
    await page.goto("/bag");
    await expect(bagLine(page, strawberry.name)).toHaveCount(1);
  });

  test("cannot be found from an Order number or a guess", async ({ page }) => {
    const checkoutId = randomUUID();
    const email = `private-${checkoutId}@example.com`;
    const number = await insertOrder({ token: randomBytes(32).toString("base64url"), checkoutId, email });

    for (const guess of [String(number), "x".repeat(43)]) {
      await page.goto(`/order/${guess}`);
      await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
      await expect(page.getByText(email)).toHaveCount(0);
    }
  });
});
