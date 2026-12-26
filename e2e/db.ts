import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

/*
 * Changes data directly in the local Supabase database, the way an Admin's edit
 * eventually will, then asks the running storefront to refresh its cache. Only
 * ever point this at the local stack (ADR-0003).
 */
export const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const REVALIDATE_TOKEN = process.env.REVALIDATE_TOKEN ?? "e2e-revalidate-token";
/** The local Supabase API (Auth). The anon key is read from the environment by the app itself. */
export const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;

const migrations = path.join(__dirname, "..", "supabase", "migrations");

let connection: ReturnType<typeof postgres> | undefined;
const sql = () => {
  // resetDatabase() truncates tables, so refuse anything but the local stack.
  const { hostname } = new URL(DATABASE_URL);
  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(hostname)) {
    throw new Error(`Refusing to change data in ${hostname}: the browser tests only run against the local Supabase stack.`);
  }
  return (connection ??= postgres(DATABASE_URL, { max: 1, prepare: false }));
};

/** A quoted SQL literal. Only for values the tests themselves write. */
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** Drop the storefront's cached catalogue so the next request reads the database again. */
async function refreshStorefront() {
  const response = await fetch(`${BASE_URL}/api/revalidate`, {
    method: "POST",
    headers: { "x-revalidate-token": REVALIDATE_TOKEN },
  });
  if (!response.ok) {
    throw new Error(
      `Could not refresh the storefront (${response.status}). Start it with REVALIDATE_TOKEN=${REVALIDATE_TOKEN}.`,
    );
  }
}

/** Empty the catalogue tables and replay the starting data, exactly as `supabase db reset` leaves them. */
export async function resetDatabase() {
  const files = readdirSync(migrations);
  const replay = ["_starting_data.sql", "_starting_ingredients.sql"].map((suffix) => {
    const file = files.find((name) => name.endsWith(suffix));
    if (!file) throw new Error(`No *${suffix} migration found.`);
    return readFileSync(path.join(migrations, file), "utf8");
  });
  await sql().unsafe("truncate table options, choice_groups, sizes, products, categories cascade");
  for (const statements of replay) await sql().unsafe(statements);
  await refreshStorefront();
}

export async function setCategoryHidden(name: string, hidden: boolean) {
  await sql().unsafe(`update categories set hidden = ${hidden ? "true" : "false"} where name = ${literal(name)}`);
  await refreshStorefront();
}

export async function setProductStatus(slug: string, status: "available" | "sold-out" | "hidden") {
  await sql().unsafe(`update products set status = ${literal(status)} where slug = ${literal(slug)}`);
  await refreshStorefront();
}

/** A Product's Status as the database holds it (not as any page shows it). */
export async function productStatus(slug: string): Promise<string | undefined> {
  const rows = await sql().unsafe(`select status from products where slug = ${literal(slug)}`);
  return rows[0]?.status;
}

/** Approve an address to sign in to Inventory, as an Admin adding it in the Supabase dashboard would. */
export async function addAdmin(email: string) {
  await sql().unsafe(`insert into admins (email) values (${literal(email)}) on conflict do nothing`);
}

export async function removeAdmin(email: string) {
  await sql().unsafe(`delete from admins where email = ${literal(email)}`);
}

/**
 * Put back the made-up sample Orders exactly as their migration leaves them: the only Orders, at
 * their first stages, with dates worked out from today.
 */
export async function restoreSampleOrders() {
  const sampleData = readdirSync(migrations).find((file) => file.endsWith("_sample_orders.sql"));
  if (!sampleData) throw new Error("No *_sample_orders.sql migration found.");
  await deleteOrders();
  await sql().unsafe(readFileSync(path.join(migrations, sampleData), "utf8"));
}

/** An Order as the database holds it (not as any page shows it), found by the Customer's name. */
export async function savedOrder(customerName: string) {
  const [row] = await sql().unsafe(
    `select number, stage, payment_intent_id from orders where customer_name = ${literal(customerName)}`,
  );
  return row as unknown as { number: number; stage: string; payment_intent_id: string | null } | undefined;
}

/** Change an Order's stage behind an open page's back, as another Admin would. */
export async function setOrderStage(number: number, stage: "new" | "preparing" | "ready" | "completed") {
  await sql().unsafe(`update orders set stage = ${literal(stage)} where number = ${Number(number)}`);
}

/** Remove every Order and unpaid checkout, so a journey can count the ones it makes. */
export async function deleteOrders() {
  await sql().unsafe("truncate table order_lines, orders, checkouts");
}

/** The totals, in cents, of the Orders placed under an email address. */
export async function orderTotals(email: string): Promise<number[]> {
  const rows = await sql().unsafe(`select total_cents from orders where email = ${literal(email)}`);
  return rows.map((row) => row.total_cents as number);
}

/**
 * Write one paid-looking Delivery Order straight into the database, as a confirmed checkout would
 * leave it, for the journeys about its confirmation page. No payment is involved.
 */
export async function insertOrder(order: { token: string; checkoutId: string; email: string }) {
  const [{ id, number }] = await sql().unsafe(`
    insert into orders (token, checkout_id, payment_intent_id, customer_name, email, phone, fulfilment,
      address, date, window_start, subtotal_cents, delivery_fee_cents, total_cents)
    values (${literal(order.token)}, ${literal(order.checkoutId)}, ${literal(`pi_e2e_${order.checkoutId}`)},
      'Sample Customer', ${literal(order.email)}, '0900 000 0000', 'delivery', '1 Example Street',
      '2027-06-15', 14, 6400, 800, 7200)
    returning id, number`);
  await sql().unsafe(`
    insert into order_lines (order_id, position, product_slug, product_name, size_label, size_detail, options,
      message, qty, unit_price_cents)
    values (${literal(id)}, 0, 'strawberry-charlotte', 'Strawberry Charlotte', '8″', 'Serves 10–12',
      '[{"group":"Sponge","option":"Dark chocolate"}]', 'Happy birthday, Mia', 1, 6400)`);
  return number as number;
}

export async function closeDatabase() {
  await connection?.end();
  connection = undefined;
}
