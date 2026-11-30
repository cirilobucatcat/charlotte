# Charlotte

A cake shop storefront: an editorial, warm off-white site with a refined serif, brand-pink fields, and every cake set in an arch.

The catalogue (Products, Categories, Sizes, Choice groups and Options) lives in a Supabase Postgres database, read by server-only code. The bag (cart) is stored in `localStorage`. Terms are defined in [`GLOSSARY.md`](GLOSSARY.md) and decisions in [`docs/adr/`](docs/adr).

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

Open [http://localhost:3000](http://localhost:3000).

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on :3000 (writes to `.next/dev`, so it can run alongside a build) |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen && tsc --noEmit`: typecheck outside a build |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright browser journeys (see [Testing](#testing)) |
| `npm run db:generate` | Write a migration into `supabase/migrations` after editing `lib/db/schema.ts` |

`npm run build`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e` should all pass with zero errors. The build and the browser tests read the database, so start Supabase first.

## Testing

**Unit tests** (Vitest) sit beside the code they test as `lib/*.test.ts`. They cover pure logic only (matching Bag lines against catalogue data, prices with cents, filters) and need no database.

**Browser journeys** (Playwright) live in `e2e/` and run in two projects: desktop Chromium, and an iPhone 14 in WebKit (390px wide, below the 768px breakpoint). Every journey runs in both. Where the layout differs (filter sets, the "+" card button, the menu sheet) a test branches on the project.

```bash
npx playwright install chromium webkit   # once, to download the browsers
npm run test:e2e
```

The browser tests need the local Supabase stack (`npx supabase start`), as ADR-0003 explains. Playwright starts the production build (`next build && next start`) itself, on :3000 or on `PORT` if you set it. If something is already listening there it is reused instead (start it with `REVALIDATE_TOKEN=e2e-revalidate-token` and `DATABASE_URL` set), which is handy with `npm run build && npm run start` in another terminal. `npm run dev` also works but compiles each route on first visit, so it is slower. Locally the tests run one at a time for that reason; CI runs them in parallel against the production build, which it builds in an earlier step so Playwright only starts the server.

The journeys find things by role, label and visible text rather than class names, and they spell out product names and prices instead of importing `lib/products`. That way they check what customers see rather than what the code says.

Journeys that change data (`e2e/catalogue-changes.spec.ts`, plus `e2e/inventory.spec.ts` for the Inventory list and Status and `e2e/edit-product.spec.ts` for editing a Product, which sign in for real and change data through Inventory itself) share one database, so they run last, one project at a time. `e2e/db.ts` resets the database to the starting data around them, changes it directly (for example sets a Status), and then refreshes the storefront's cached catalogue through `POST /api/revalidate`. That route answers 404 unless `REVALIDATE_TOKEN` is set.

The admin journeys (`e2e/admin.spec.ts`) use the real sign-in link: they read it from the local Supabase test mailbox through its HTTP API (`e2e/mailbox.ts`). That needs `SUPABASE_ANON_KEY` where the app runs: in `.env.local` locally (the server reads it), and exported by CI. Each test gets its own approved address, because a sign-in link only works in the browser that asked for it. A successful sign-in saves the session to `e2e/.auth/` (git-ignored) for later Inventory journeys.

The [CI workflow](.github/workflows/ci.yml) runs on every pull request and on pushes to `main`: install, start the local Supabase stack, lint, typecheck, build, unit tests, then the browser journeys. If the journeys fail, the Playwright report is attached to the run as an artifact.

## Routes

| Route | Page |
| --- | --- |
| `/` | Home: hero, collection, marquee, occasions, atelier |
| `/shop/[slug]` | Product page (`/cakes/[slug]` redirects here permanently) |
| `/bag` | Bag and order summary |
| `/admin` | Inventory (private): redirects to `/admin/inventory` |
| `/admin/inventory` | Inventory: every Product by Category, with Status controls. Needs an approved Admin |
| `/admin/inventory/[id]` | Edit a Product: text, Badge, Tags, Tint, Message switch, Status, Sizes and Choice groups |
| `/admin/sign-in` | Email field and "Send sign-in link" |
| `/admin/confirm` | Where the emailed link lands; trades it for a session |

Unknown slugs, Hidden Products and Products in a hidden Category return a 404 via `notFound()`.

## Project structure

```
app/                  Root layout and globals.css (design tokens)
app/(shop)/           Storefront routes and their layout (header, footer, tab bar, Bag provider)
app/admin/            Inventory: its own layout, sign-in, confirm route, server actions
app/api/revalidate/   Cache refresh for the browser tests
components/           Shared UI: Button, Arch, ProductCard, SizePicker, Accordion, ...
components/illustrations/   Flat SVG cakes
lib/catalogue-data.ts Server-only cached reads of the catalogue (the storefront)
lib/inventory-data.ts Server-only, uncached reads and writes for Inventory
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
public/               Static assets
.github/workflows/    CI
```

### Catalogue and database

Products, Categories, Sizes, Choice groups and Options live in Postgres. The tables are defined in `lib/db/schema.ts`; **Row Level Security is on for every table with no policies**, so the public Supabase key reads nothing, and all access goes through server-only code (`lib/db/client.ts`, which uses the pooled connection string with prepared statements off).

- **Migrations** are generated by drizzle-kit straight into `supabase/migrations` (`npm run db:generate`), so there is one source of truth. The starting data (two Categories, the four Products, prices in cents marked as Sample prices) is a migration too, so `npx supabase db reset` leaves a database with the schema and the starting data.
- **Reads** go through `lib/catalogue-data.ts`: `'use cache'` functions tagged `catalogue`. Their `cacheLife` meets the `ensureStatic = "navigation"` limits the product page needs. After changing data, revalidate the `catalogue` tag. Hidden Products and Products in a hidden Category never leave that module.
- **Tints and Tags** are fixed lists in code (`lib/catalogue.ts`); the database stores their keys.
- **Artwork** (illustrations, hero cake palettes, bag thumbnails) stays in code, keyed by slug, in `lib/artwork.ts`, until photos replace it. The three hero slides stay in code too; a slide whose Product is Hidden drops out.
- Prices are cents; `formatPrice` shows "$48" when whole and "$4.50" otherwise. "From" is the lowest Size price, and the first Size by position is selected by default.
- Admins change Products in Inventory (`/admin/inventory`): a Status from the list, everything else on the Product's edit page. Saving refreshes the cached catalogue straight away (`updateTag`), so the shop shows the change without a redeploy. Categories (adding, renaming, hiding, ordering), new Products and photos still change by editing the database, then waiting for the cache to refresh (up to 5 minutes) or revalidating the `catalogue` tag.
- Saving a Product is one transaction and the last save wins. Sizes, Choice groups and Options keep their IDs when edited, so Bag lines survive renames; removing one makes matching Bag lines unavailable.

### Bag

`lib/bag.ts` holds the Bag's logic and `lib/cart.tsx` its store. The store is an external store read through `useSyncExternalStore`. The server snapshot is always the empty bag, so hydration never mismatches. Check `hydrated` before showing cart-dependent UI.

- Storage key: `charlotte:cart:v2`. The old `charlotte:cart:v1` is removed on load.
- A line stores the Product (slug, plus the name it was added under for display), the Size ID, `{ choiceGroupId: optionId }`, the Message, the date and the quantity. It stores no price: totals always use today's prices.
- Lines merge on Product, Size, Options, Message and date. Quantity is clamped to 1–9. Delivery is $8.
- A line is **unavailable** when its Product is missing, Hidden or Sold out (or in a hidden Category), or when its Size or an Option no longer exists. The Bag page keeps it, says "No longer available", leaves it out of the total and offers only "Remove".
- The Bag page passes the visible catalogue to `BagView` from the server, because the server cannot see what the browser's bag holds.

### Admin sign-in

Admins sign in to `/admin` with an email link; there are no passwords and no public sign-up. Only addresses in the `admins` table are emailed, and every admin request checks that the session's email is still in it, so a session obtained by calling Supabase directly opens nothing. Sessions last 30 days from the last visit. The sign-in form answers every valid address with the same message, so it cannot be used to find out who the Admins are. Locally, `supabase/seed.sql` adds the test Admin `admin@example.test`; open the sign-in email in the local test mailbox at [http://127.0.0.1:54324](http://127.0.0.1:54324). The link only works in the browser that asked for it.

## Handover steps for a person

These are not done by the code. Someone with access to the Vercel and Supabase accounts does them once:

1. **Create the Supabase projects** through the Vercel Marketplace: one for production and one for development.
2. **Connect the environment variables** in Vercel: Production gets the production project's; Preview and Development get the development project's. `DATABASE_URL` must be Supabase's *pooled* (transaction-mode) connection string; the app turns prepared statements off for it.
3. **Apply the migrations and starting data** to both projects, for example with `npx supabase link --project-ref <ref>` and `npx supabase db push` (once per project). The starting data is part of the migrations. Check the Supabase docs for the current commands.
4. **Add Admin addresses** to the `admins` table in each Supabase project's dashboard (Table editor: one row per address, lower-case). Nobody can sign in to Inventory until there is a row. The seeded `admin@example.test` exists locally only.
5. **Set the Site URL and redirect URLs in Supabase Auth** (Authentication, URL configuration) for each project: the Site URL is the site's address, and the redirect URLs must allow `<site address>/admin/confirm` (for the development project, also the Vercel preview addresses, for example `https://*-<team>.vercel.app/admin/confirm`).
6. **Consider custom SMTP for production** (Authentication, SMTP settings). Supabase's built-in email is heavily rate-limited and meant for trying things out, so sign-in emails may be slow or refused.
7. **Set `SUPABASE_URL` and `SUPABASE_ANON_KEY`** in Vercel for each environment (the Vercel Marketplace integration may already provide them). Use the project URL and the anon (public) key, never the service-role key.
8. **Keep "Confirm email" on** in each hosted project (Authentication, Providers, Email; it is the default). The gate trusts a verified email, so an address nobody has confirmed must never count as signed in.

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

- Search, account and saved (the buttons have no action)
- Footer Care links (`href="#"`)
- Checkout
- Newsletter backend (the form only shows a thank-you)
- The bag's collection and delivery time picker

"Start your design" links to the Strawberry Charlotte product page.
