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
  const startingData = readdirSync(migrations).find((file) => file.endsWith("_starting_data.sql"));
  if (!startingData) throw new Error("No *_starting_data.sql migration found.");
  await sql().unsafe("truncate table options, choice_groups, sizes, products, categories cascade");
  await sql().unsafe(readFileSync(path.join(migrations, startingData), "utf8"));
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

export async function closeDatabase() {
  await connection?.end();
  connection = undefined;
}
