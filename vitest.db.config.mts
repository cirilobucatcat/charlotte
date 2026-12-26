import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/*
 * `npm run test:db`: the server-side checkout against the local Supabase database, with a stand-in
 * for Stripe. Needs `npx supabase start`. `npm test` leaves these out, so it needs no database.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // Next.js resolves `server-only` for server code; outside Next it only throws.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    include: ["lib/**/*.db.test.ts"],
    env: { DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" },
    fileParallelism: false,
  },
});
