import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/*
 * One connection pool per server instance, using the database owner's role, so
 * Row Level Security (on, with no policies) does not apply to it. On Vercel,
 * DATABASE_URL is Supabase's pooled (transaction-mode) connection string, which
 * does not support prepared statements, hence `prepare: false`.
 */
const globalForDb = globalThis as unknown as { charlotteSql?: ReturnType<typeof postgres> };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local (see the README).");
  }
  return postgres(url, { prepare: false, max: Number(process.env.DATABASE_POOL_MAX) || 5, idle_timeout: 20 });
}

const sql = (globalForDb.charlotteSql ??= connect());

export const db = drizzle(sql, { schema });
