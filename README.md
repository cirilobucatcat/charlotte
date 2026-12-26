# Charlotte

A cake shop storefront: an editorial, warm off-white site with a refined serif, brand-pink fields, and every cake set in an arch.

The catalogue (Products, Categories, Sizes, Choice groups and Options) lives in a Supabase Postgres database, read by server-only code. Supabase setup (local stack, hosted projects, every environment variable, troubleshooting) is in [`docs/supabase.md`](docs/supabase.md). The bag (cart) is stored in `localStorage`. Customers check out with a Stripe **test** card and get an Order; no real money can move ([`docs/checkout.md`](docs/checkout.md), which also lists the owner's Stripe setup steps). Terms are defined in [`GLOSSARY.md`](GLOSSARY.md) and decisions in [`docs/adr/`](docs/adr).

## Stack

- [Next.js](https://nextjs.org) 16 (App Router, `cacheComponents` and `partialPrefetching` enabled)
- React 19 and TypeScript
- Tailwind CSS v4, loaded through `@tailwindcss/turbopack`
- Supabase Postgres, with [Drizzle](https://orm.drizzle.team) for the schema and queries
- No component library and no icon package

## Getting started

You need Node 24 and [Docker](https://www.docker.com/products/docker-desktop/) (the database runs locally in it).

```bash
npm install
npx supabase start          # local Postgres with the schema and starting data
cp .env.example .env.local  # points the app at it
npx supabase status -o env  # copy API_URL and ANON_KEY into .env.local as SUPABASE_URL and SUPABASE_ANON_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). New to the Supabase side? [`docs/supabase.md`](docs/supabase.md) explains each step and what to do when `npm run doctor` reports something missing.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on :3000 (writes to `.next/dev`, so it can run alongside a build) |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen && tsc --noEmit`: typecheck outside a build |
| `npm test` | Vitest unit tests |
| `npm run test:db` | Checkout, Orders and refunds against the local database, with a stand-in for Stripe |
| `npm run test:e2e` | Playwright browser journeys (see [Testing](#testing)) |
| `npm run doctor` | Which checks can run on this machine: Docker, the local Supabase stack, its mailbox, env vars |
| `npm run db:generate` | Write a migration into `supabase/migrations` after editing `lib/db/schema.ts` |

`npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db` and `npm run test:e2e` should all pass with zero errors. The build and the browser tests read the database, so start Supabase first.

## Testing

**Unit tests** (Vitest) sit beside the code they test as `lib/*.test.ts`. They cover pure logic only (matching Bag lines against catalogue data, prices with cents, filters) and need no database.

**Database tests** (`lib/**/*.db.test.ts`, `npm run test:db`) run checkout and the admin's Orders against the local Supabase database with a stand-in for Stripe (ADR-0006): totals, exactly one Order under repeated and concurrent confirmation, refused payments, privacy, the 30-day deletion, Order stages, cancelling with its refund, and the sample Orders.

**Browser journeys** (Playwright) live in `e2e/` and run in two projects: desktop Chromium, and an iPhone 14 in WebKit (390px wide, below the 768px breakpoint). Every journey runs in both. Where the layout differs (filter sets, the "+" card button, the menu sheet) a test branches on the project.

```bash
npx playwright install chromium webkit   # once, to download the browsers
npm run test:e2e
```

The browser tests need the local Supabase stack (`npx supabase start`), as ADR-0003 explains. Playwright starts the production build (`next build && next start`) itself, on :3000 or on `PORT` if you set it. If something is already listening there it is reused instead (start it with `REVALIDATE_TOKEN=e2e-revalidate-token` and `DATABASE_URL` set), which is handy with `npm run build && npm run start` in another terminal. `npm run dev` also works but compiles each route on first visit, so it is slower. Locally the tests run one at a time for that reason; CI runs them in parallel against the production build, which it builds in an earlier step so Playwright only starts the server.

**Payment journeys** (`e2e/checkout-payment.spec.ts`, and `e2e/orders-payment.spec.ts` for following a bought cake through the admin and refunding it) pay with Stripe's test cards, so they need test keys in the environment (`.env.local` is not read for this):

```bash
STRIPE_SECRET_KEY=sk_test_... STRIPE_PUBLISHABLE_KEY=pk_test_... npm run test:e2e
```

Without both they are skipped, with the reason. In CI they come from the `STRIPE_TEST_SECRET_KEY` and `STRIPE_TEST_PUBLISHABLE_KEY` secrets.

The journeys find things by role, label and visible text rather than class names, and they spell out product names and prices instead of importing `lib/products`. That way they check what customers see rather than what the code says.

Journeys that change data (`e2e/catalogue-changes.spec.ts`, plus `e2e/inventory.spec.ts` for the Inventory list and Status, `e2e/edit-product.spec.ts` for editing a Product and `e2e/new-product.spec.ts` for new Products, Duplicate and photos (they upload real files to the local Storage bucket) and `e2e/categories.spec.ts` for Categories and ordering and `e2e/admin-frame.spec.ts` for the admin's navigation, layout and widths, and `e2e/orders.spec.ts` for the Overview and Orders, which sign in for real and change data through Charlotte's admin itself) share one database, so they run last, one project at a time and with one worker, so no two spec files reset it under each other. `e2e/db.ts` resets the database to the starting data around them, changes it directly (for example sets a Status), and then refreshes the storefront's cached catalogue through `POST /api/revalidate`. That route answers 404 unless `REVALIDATE_TOKEN` is set.

**Known limitation: a stale page after a change.** Next.js dates a cached page when it is *written*. A page that was already being rebuilt (by a link prefetch, say) when an Admin's change called `updateTag` can have read the old data and still be written afterwards, so it looks fresh and serves the old data until the next change or until its `cacheLife` runs out. This is the framework's behaviour, and it can happen on the live site too. The journeys avoid it by letting the open page finish its requests before changing anything (`settle` in `e2e/helpers.ts`, `openAdmin` in `e2e/inventory.ts`); they do not retry or wait longer to hide it. `networkidle` only covers what a full page load started, and admin pages never reach it (their prefetches of the shop, from "View shop", stay open), so the wait is made on shop pages only and the race is made unlikely, not impossible.

**Checkout without payment** (`e2e/checkout.spec.ts`, "The checkout page"): these need test-shaped keys for checkout to draw its form, but pay nothing. They are skipped without keys.

The admin journeys (`e2e/admin.spec.ts`) use the real sign-in link: they read it from the local Supabase test mailbox through its HTTP API (`e2e/mailbox.ts`). That needs `SUPABASE_ANON_KEY` where the app runs: in `.env.local` locally (the server reads it), and exported by CI. Each test gets its own approved address, because a sign-in link only works in the browser that asked for it. A successful sign-in saves the session to `e2e/.auth/` (git-ignored) for later Inventory journeys.

The [CI workflow](.github/workflows/ci.yml) runs on every pull request and on pushes to `main`: install, start the local Supabase stack, lint, typecheck, build, unit tests, database tests, then the browser journeys. If the journeys fail, the Playwright report is attached to the run as an artifact.

## Routes

| Route | Page |
| --- | --- |
| `/` | Home: hero, collection, marquee, occasions, atelier |
| `/shop/[slug]` | Product page (`/cakes/[slug]` redirects here permanently) |
| `/bag` | Bag and order summary |
| `/admin` | Charlotte's admin (private): the Overview (recent Orders, sales totals, Products that need attention) |
| `/admin/orders` | Orders, newest first, filtered by Order stage; the chosen one beside the list, to move along or cancel (which refunds it) |
| `/admin/inventory` | Charlotte's admin: every Product by Category; choose one to change its Status. Needs an approved Admin |
| `/admin/inventory/categories` | Categories: add, rename, reorder, hide or show, delete when empty |
| `/admin/inventory/new` | New Product: a name and a Category. It starts Hidden and opens its edit form |
| `/admin/inventory/[id]` | Edit a Product: text, Badge, Tags, Tint, Message switch, photos, Status, Sizes and Choice groups; Duplicate |
| `/admin/sign-in` | Email field and "Send sign-in link" |
| `/admin/confirm` | Where the emailed link lands; trades it for a session |

Unknown slugs, Hidden Products and Products in a hidden Category return a 404 via `notFound()`.

## Project structure

```
app/                  Root layout and globals.css (design tokens)
app/(shop)/           Storefront routes and their layout (header, footer, tab bar, Bag provider)
app/admin/            Charlotte's admin: its frame, Inventory, sign-in, confirm route, server actions
app/api/revalidate/   Cache refresh for the browser tests
app/api/stripe/       Stripe's webhook
components/           Shared UI: Button, Arch, ProductCard, SizePicker, Accordion, ...
components/illustrations/   Flat SVG cakes
lib/catalogue-data.ts Server-only cached reads of the catalogue (the storefront)
lib/inventory-data.ts Server-only, uncached reads and writes for Inventory
lib/inventory-writes.ts Server-only writes: new and duplicated Products, photo records, Categories and ordering
lib/categories.ts     Category form validation, the Delete blocker, moving an ID up or down, pure
lib/photo-storage.ts  Server-only Supabase Storage calls (signed upload address, delete)
lib/photos.ts         Photo limits, stored paths, alt text, the no-image rule, pure
lib/slug.ts           Slugs from names, pure
lib/inventory.ts      Inventory list logic (lowest price, grouping), pure
lib/product-form.ts   Product edit form values and validation, pure
lib/catalogue.ts      Catalogue types and pure logic (filters, "from" price, defaults)
lib/artwork.ts        Illustrations, hero palettes and slides, keyed by slug
lib/bag.ts            Bag lines: merging, matching against the catalogue, totals
lib/cart.tsx          CartProvider and useCart()
lib/db/               Drizzle schema and the server-only database client
lib/admin.ts          The Admin gate: requireAdmin() checks the session's email against `admins`
lib/supabase/         Supabase Auth client and cookie settings (server only)
proxy.ts              Refreshes the Admin session on /admin
lib/*.test.ts         Vitest unit tests
supabase/             Local stack config and migrations (schema and starting data)
e2e/                  Playwright browser journeys
scripts/              `npm run doctor`
public/               Static assets
.github/workflows/    CI
```

### How it works

The architecture notes (the catalogue and its cache, the Bag, Admin sign-in, Charlotte's admin) live in [`CLAUDE.md`](CLAUDE.md), under Layout and Admin auth, so each fact has one home. What a person needs to know:

- Admins change Products in Charlotte's admin (`/admin/inventory`): a Status beside the list, everything else on the Product's edit page. Saving refreshes the shop straight away, with no redeploy. Admins can also create a Product (it starts Hidden), duplicate one, move Products up and down within their Category, and add up to four photos (JPEG, PNG or WebP, 5 MB each); a Product with no photo and no built-in artwork stays Hidden. On the Categories screen (`/admin/inventory/categories`) they add, rename, reorder, hide and show Categories (hiding one hides its Products on the shop without changing their own Status) and delete a Category once it has no Products, Hidden ones included. The shop's filters and grid follow that order straight away.
- Admins sign in with an email link; there are no passwords. Locally, sign in as `admin@example.test` and open the email in the test mailbox at [http://127.0.0.1:54324](http://127.0.0.1:54324). The link only works in the browser that asked for it.
- The Bag lives in the customer's browser (`localStorage`), so the server never sees it.

## Handover steps for a person

These are not done by the code (the same steps, with more detail, are in [`docs/supabase.md`](docs/supabase.md)). Someone with access to the Vercel and Supabase accounts does them once:

1. **Create the Supabase projects** through the Vercel Marketplace: one for production and one for development.
2. **Connect the environment variables** in Vercel: Production gets the production project's; Preview and Development get the development project's. `DATABASE_URL` must be Supabase's *pooled* (transaction-mode) connection string; the app turns prepared statements off for it.
3. **Apply the migrations and starting data** to both projects, for example with `npx supabase link --project-ref <ref>` and `npx supabase db push --remote` (once per project). Without `--remote` the CLI works on the local database. The starting data is part of the migrations. Check the Supabase docs for the current commands.
4. **Add Admin addresses** to the `admins` table in each Supabase project's dashboard (Table editor: one row per address, lower-case). Nobody can sign in to Charlotte's admin until there is a row. The seeded `admin@example.test` exists locally only.
5. **Set the Site URL and redirect URLs in Supabase Auth** (Authentication, URL configuration) for each project: the Site URL is the site's address, and the redirect URLs must allow `<site address>/admin/confirm` (for the development project, also the Vercel preview addresses, for example `https://*-<team>.vercel.app/admin/confirm`).
6. **Check Storage.** The `product-photos` bucket (public read, JPEG/PNG/WebP, 5 MB) and its Admin-only write policies come with the migrations; confirm the bucket exists in each project's Storage page after `db push --remote`, and that `SUPABASE_URL` is set in every environment that builds the site, because the build uses it to allow the bucket's images.
7. **Consider custom SMTP for production** (Authentication, SMTP settings). Supabase's built-in email is heavily rate-limited and meant for trying things out, so sign-in emails may be slow or refused.
8. **Set `SUPABASE_URL` and `SUPABASE_ANON_KEY`** in Vercel for each environment (the Vercel Marketplace integration may already provide them). Use the project URL and the anon (public) key, never the service-role key.
9. **Keep "Confirm email" on** in each hosted project (Authentication, Providers, Email; it is the default). The gate trusts a verified email, so an address nobody has confirmed must never count as signed in.

For checkout, follow the Stripe steps in [`docs/checkout.md`](docs/checkout.md): test keys in Vercel, CI and `.env.local`, the optional webhook, and checking the daily deletion job.

Locally, copy `.env.example` to `.env.local`; it points at the local Supabase stack.

## Design system

All UI uses the Charlotte Design System: the tokens and utilities in `app/globals.css` plus the shared components in `components/`.

- **Type:** Instrument Serif for display, Jost for reading text and UI
- **Colour:** `ground`, `surface`, `ink`, `muted`, `line`, `pink`, `pink-soft`, `rose`, and the `on-dark` set for dark sections
- **Shape:** products sit in arches (`rounded-arch`); buttons and chips are pills
- **Depth:** hairlines instead of shadows
- **Motion:** slow and quiet, and it respects `prefers-reduced-motion`

Avoid raw hex values in class names and Tailwind's default palette. If something new is needed, add a token or shared component rather than one-off styles. See `CLAUDE.md` for the full guidelines.

## Responsive behaviour

Below `md` (768px) the mobile layout applies: 2-up cards with a "+" button, a fixed bottom tab bar, and a menu sheet in place of the nav links (below 860px).

## Not implemented yet

- Customer accounts and saved Products (by design)
- Emails and live payments (by design: ADR-0005)
- Newsletter backend (the form only shows a thank-you)

"Start your design" links to the Strawberry Charlotte product page.
