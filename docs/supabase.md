# Supabase setup

Charlotte keeps its catalogue, Admin sign-in and Product photos in Supabase (ADR-0001). This page is everything needed to make the code work: running it locally, setting up a hosted project, what each environment variable does, how the schema and its data are managed, and what to check when something is missing. The README has the short version; the architecture notes are in `CLAUDE.md`.

## What the app uses

| Part of Supabase | Used for | Where in the code |
| --- | --- | --- |
| **Postgres** | The catalogue (Products, Categories, Sizes, Choice groups, Options, photo records) and the `admins` list | `lib/db/` (Drizzle), read by `lib/catalogue-data.ts` (storefront) and `lib/inventory-data.ts` / `lib/inventory-writes.ts` (Inventory) |
| **Auth** | The Admin sign-in link (no passwords) | `lib/supabase/server.ts`, `app/admin/actions.ts`, `app/admin/confirm/route.ts`, `proxy.ts` |
| **Storage** | The public-read `product-photos` bucket | `lib/photo-storage.ts`, `lib/photos.ts` |

Everything talks to Supabase from the **server**. The one exception is a photo upload: the browser sends the file straight to Storage on a one-time signed address (ADR-0004). No service-role key is used anywhere, and none should ever be added to the environment.

## Environment variables

Copy `.env.example` to `.env.local` and fill it in. Next.js reads `.env.local` for `npm run dev` and `npm run build`, and the Playwright config and `npm run doctor` read it too.

| Variable | Needed by | What it is |
| --- | --- | --- |
| `DATABASE_URL` | `dev`, `build`, `start`, `test:e2e`, `db:generate` | Postgres connection string. Locally `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. On a hosted project use Supabase's **pooled (transaction-mode)** connection string (port 6543); the app turns prepared statements off for it. |
| `SUPABASE_URL` | `dev`, `build`, `start`, `test:e2e` | The project's API URL. Used for Auth, Storage and photo addresses. **It must be set when building**: `next.config.ts` reads it to let `next/image` load the photos. Locally `http://127.0.0.1:54321`. |
| `SUPABASE_ANON_KEY` | Admin sign-in, photo uploads, `test:e2e` | The project's anon (public) key. Never the service-role key. |
| `REVALIDATE_TOKEN` | `test:e2e` only | When set, `POST /api/revalidate` with header `x-revalidate-token` refreshes the cached catalogue. Leave it unset in production: the route then answers 404. |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | checkout | Not Supabase: Stripe test mode. See [`checkout.md`](checkout.md). |
| `DATABASE_POOL_MAX` | optional | Connections per server instance. Defaults to 5. |

None of these are `NEXT_PUBLIC_`, on purpose: nothing in the browser bundle reads them. The session cookies are `Secure` only when `VERCEL=1`, so plain `http://localhost` works.

## Run it locally

You need Node 24 and [Docker](https://www.docker.com/products/docker-desktop/) running. The Supabase CLI is used through `npx`, so there is nothing else to install.

```bash
npm install
npx supabase start             # first run downloads images; it applies every migration and seed.sql
npx supabase status -o env     # prints API_URL and ANON_KEY (and the keys you must not copy)
cp .env.example .env.local     # PowerShell: Copy-Item .env.example .env.local
```

In `.env.local`, set `SUPABASE_URL` to the `API_URL` value and `SUPABASE_ANON_KEY` to the `ANON_KEY` value. `DATABASE_URL` in `.env.example` already points at the local database. Then:

```bash
npm run doctor     # reports Docker, the stack, the test mailbox and the env vars
npm run dev        # http://localhost:3000
```

What the local stack gives you:

- **Database** on port 54322, with the schema and the starting data (the four Products) already in it.
- **API** (Auth and Storage) on port 54321, including the `product-photos` bucket and its policies.
- **A test mailbox** on [http://127.0.0.1:54324](http://127.0.0.1:54324). Sign-in emails land there; nothing is sent to a real address.
- **An Admin**: `admin@example.test`, added by `supabase/seed.sql`. Open `/admin/sign-in`, enter it, then open the email in the mailbox and follow the link. The link only works in the browser that asked for it (PKCE).

Everyday commands:

| Command | What it does |
| --- | --- |
| `npx supabase status` | URLs and keys of the running stack |
| `npx supabase db reset` | Rebuilds the local database from `supabase/migrations` and `supabase/seed.sql`. **Local changes are lost.** |
| `npx supabase stop` | Stops the stack (add `--no-backup` to also discard its data) |

`npm run build` and `npm run dev` read the catalogue while they run, so they need the stack up (or a hosted project in `.env.local`). `npm run lint`, `npm run typecheck` and `npm test` need no database; `npm run test:db` needs the local one. The browser tests (`npm run test:e2e`) need the local stack and its mailbox, as ADR-0003 explains; never point them at a hosted project (`e2e/db.ts` refuses anything but a local address).

## Set up a hosted project

These steps are done by a person with access to the accounts, once per project (production and development, ADR-0001). Menu names in the Supabase dashboard change over time, so check the Supabase docs if one has moved.

1. **Create the project** (through the Vercel Marketplace, or at supabase.com). Note its Project URL, anon key and database password.
2. **Apply the migrations.** From a checkout of this repository:

   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>   # the project's reference ID
   npx supabase db push --remote --dry-run # what would be applied
   npx supabase db push --remote
   ```

   **`--remote` matters:** without it the current CLI works on the *local* database and can report a hosted project as up to date. `npx supabase migration list --remote` compares the two.

   This creates the tables, the starting Products, the `admins` table, the `product-photos` bucket and its policies, and the `is_admin()` function. It does **not** run `seed.sql`, so `admin@example.test` never reaches a hosted project.
3. **Add Admins.** In the Table editor, open `admins` and add one row per approved address, or run:

   ```sql
   insert into admins (email) values ('person@example.com');
   ```

   Addresses must be lower-case and trimmed (a check constraint refuses anything else). Nobody can sign in until there is a row.
4. **Authentication settings.** Set the Site URL to the site's address, and add `<site address>/admin/confirm` to the redirect URLs (for the development project also the Vercel preview addresses, for example `https://*-<team>.vercel.app/admin/confirm`). Keep **Confirm email** on: the Admin gate trusts a verified email, and `is_admin()` also requires a confirmed address.
5. **Email delivery.** Supabase's built-in email is heavily rate-limited and meant for trying things out. For production configure custom SMTP, or sign-in links may be slow or refused.
6. **Storage.** After `db push --remote`, confirm the `product-photos` bucket exists (public, JPEG/PNG/WebP, 5 MB limit).
7. **Environment variables** in Vercel (Production gets the production project's; Preview and Development get the development project's): `DATABASE_URL` (the pooled connection string), `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Make sure `SUPABASE_URL` is available at **build** time too. Do not set `REVALIDATE_TOKEN`.

The README's "Handover steps" list the same tasks as a checklist.

## How the data model is managed

- **`lib/db/schema.ts` is the source of truth.** Edit it, run `npm run db:generate`, and review the SQL it writes into `supabase/migrations`. Commit the migration with the schema change. Apply it locally with `npx supabase db reset`, and to a hosted project with `npx supabase db push --remote`.
- **Every table has Row Level Security on and no policies**, so the public key reads and writes nothing. Server code connects as the database owner through `DATABASE_URL`. Use `.enableRLS()` on every new table.
- **Sample Orders are a migration too** (`*_sample_orders.sql`), so hosted projects get them with `supabase db push --remote`. It must stay safe to run again: the browser tests replay it.
- **Starting data is a migration** (`*_starting_data.sql`): the two Categories and four Products the site launched with, every price a Sample price. It must stay a plain list of `INSERT`s into empty tables, because the browser tests replay it to reset the database. Anything else (Admins, new Categories, edited Products) is data an Admin creates in Inventory or the dashboard, not a migration.
- **Storage rules are a migration too** (`*_photo_storage.sql`): the bucket, its limits, and policies letting only an approved Admin add, see or remove objects. `public.is_admin()` is a security-definer lookup, because `admins` has no policies of its own.
- **Made-up ingredient lists are a later migration** (`*_starting_ingredients.sql`): it fills only rows still empty, so hosted projects that already had the starting data get them and an Admin's own list is kept. The browser tests replay it after the starting data.
- **Order and visibility live in the database.** `categories.position` and `products.position` (within a Category) set the order the storefront shows; `categories.hidden` and a Product's Status decide what customers see. Inventory changes them (`/admin/inventory` and `/admin/inventory/categories`), and each change refreshes the storefront's cached catalogue.
- **Products are never deleted; Categories only when empty** (ADR-0002). `products.category_id` is `ON DELETE RESTRICT`, so the database refuses to delete a Category that still has Products.

## When something is missing

Run `npm run doctor` first. It lists what is reachable and which checks can run on this machine.

| Symptom | Likely cause and fix |
| --- | --- |
| `MISSING Docker` | Start Docker Desktop. Without it `npx supabase start` cannot run, so `build`, `dev` and `test:e2e` cannot either. `lint`, `typecheck` and `npm test` still work. |
| `MISSING Supabase API` | The stack is not running: `npx supabase start`. |
| `DATABASE_URL is not set` | Copy `.env.example` to `.env.local`. |
| `SUPABASE_URL and SUPABASE_ANON_KEY are not set` | Fill both from `npx supabase status -o env` (`API_URL`, `ANON_KEY`). They are only needed for Admin sign-in and photos, so the storefront alone runs without them. |
| `next build` fails reading the catalogue | The database is unreachable or has no migrations: start the stack, or `npx supabase db reset`. |
| Product photos do not load | `SUPABASE_URL` was missing or different when the site was built. Set it and rebuild. |
| The sign-in link never arrives (local) | Look in the test mailbox at `http://127.0.0.1:54324`. The address must be in `admins`. |
| The sign-in link says it is invalid | Open it in the same browser that asked for it, and only once. Ask for a new one. |
| Signed in but sent back to sign-in | The address is not in `admins` (or has capital letters). Add it lower-case. |
| Changes made in the dashboard do not show on the shop | The storefront caches the catalogue for up to 5 minutes. Use Inventory (which refreshes it at once), or revalidate the `catalogue` tag. |
| `supabase db push --remote` asks for a password or fails to link | Run `npx supabase login` and `npx supabase link --project-ref <ref>` again; the password is the one set when the project was created. |
| `db push` says a hosted project is up to date, but it has no tables | `--remote` was left off, so the CLI checked the local database. |
