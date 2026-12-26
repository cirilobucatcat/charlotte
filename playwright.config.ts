import { defineConfig, devices } from "@playwright/test";
import { DATABASE_URL, REVALIDATE_TOKEN, SUPABASE_URL } from "./e2e/db";

const PORT = Number(process.env.PORT) || 3000;
const baseURL = `http://localhost:${PORT}`;
const CI = !!process.env.CI;

/** Journeys that change data in the database. */
const CHANGES = /(catalogue-changes|checkout-payment|inventory|edit-product|new-product|categories|admin-frame|orders|orders-payment)\.spec\.ts$/;

/*
 * Every journey in e2e/ runs in both projects: a desktop viewport and an
 * iPhone (390px wide, below the 768px breakpoint, so the mobile layout).
 *
 * The catalogue lives in the local Supabase database (`npx supabase start`), which the build
 * also needs. Journeys that change data (catalogue-changes, inventory, edit-product, new-product, categories, admin-frame, orders, orders-payment and checkout-payment specs) run last, one project at a
 * time on a single worker, and reset the database around themselves.
 *
 * The web server is the production build. CI builds in an earlier step and only
 * starts it here; locally the config builds first. If a server is already
 * listening on :3000 (for example `npm run dev`) it is reused instead.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // One worker locally: against a reused `npm run dev` server, two parallel
  // WebKit workers time out while routes compile.
  workers: CI ? undefined : 1,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chromium",
      testIgnore: CHANGES,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "phone-webkit",
      testIgnore: CHANGES,
      use: { ...devices["iPhone 14"] },
    },
    // Journeys that change catalogue data share one database, so they run last, one project at a time,
    // and on one worker: `mode: "serial"` only orders tests within a file, so with more workers two
    // spec files would run at once and reset or change the data under each other.
    {
      name: "changes-desktop-chromium",
      testMatch: CHANGES,
      dependencies: ["desktop-chromium", "phone-webkit"],
      workers: 1,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "changes-phone-webkit",
      testMatch: CHANGES,
      dependencies: ["changes-desktop-chromium"],
      workers: 1,
      use: { ...devices["iPhone 14"] },
    },
  ],
  webServer: {
    command: CI ? `npm run start -- --port ${PORT}` : `npm run build && npm run start -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !CI,
    timeout: 300_000,
    // The storefront reads the local Supabase database, lets the tests refresh its cache, and sends
    // sign-in links through the local Supabase Auth. The anon key comes from `supabase status`: CI
    // exports it, and locally the server reads it from .env.local.
    env: {
      DATABASE_URL,
      REVALIDATE_TOKEN,
      SUPABASE_URL,
      // Stripe test keys come from the environment only (see the README). Passed even when empty, so
      // that the server has exactly what the journeys think it has, whatever `.env.local` holds.
      STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? "",
      STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
      ...(process.env.SUPABASE_ANON_KEY ? { SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY } : {}),
    },
  },
});
