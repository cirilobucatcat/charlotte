import { defineConfig } from "drizzle-kit";

/*
 * The one source of truth for the schema is lib/db/schema.ts. Migrations are
 * generated straight into supabase/migrations, so `supabase db reset` applies
 * exactly what drizzle-kit wrote, and the starting data is a migration too.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./supabase/migrations",
  migrations: { prefix: "supabase" },
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" },
});
