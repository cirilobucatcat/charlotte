// `npm run doctor`: which checks can run on this machine right now? Read-only. It prints whether
// each variable is set, never its value, and always exits 0 (it reports, it does not gate).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const SUPABASE_API = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const MAILBOX = process.env.MAILBOX_URL ?? "http://127.0.0.1:54324";

/** Names of the variables set in .env.local (values are never read into the report). */
function envLocalNames() {
  if (!existsSync(".env.local")) return new Set();
  return new Set(
    readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*\S/.exec(line)?.[1])
      .filter(Boolean),
  );
}

async function reachable(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

const docker = spawnSync("docker", ["info"], { stdio: "ignore", timeout: 8000 });
const dockerUp = docker.status === 0;
const supabaseUp = await reachable(`${SUPABASE_API}/auth/v1/health`);
const mailboxUp = await reachable(`${MAILBOX}/api/v1/messages?limit=1`);
const names = envLocalNames();
const has = (name) => Boolean(process.env[name]) || names.has(name);

const rows = [
  ["Docker", dockerUp, dockerUp ? "running" : "not available: `npx supabase start` cannot run"],
  ["Supabase API", supabaseUp, supabaseUp ? SUPABASE_API : `nothing at ${SUPABASE_API}: run \`npx supabase start\``],
  ["Test mailbox", mailboxUp, mailboxUp ? MAILBOX : `nothing at ${MAILBOX}`],
  ["DATABASE_URL", has("DATABASE_URL"), has("DATABASE_URL") ? "set" : "missing: copy .env.example to .env.local"],
  ["SUPABASE_URL", has("SUPABASE_URL"), has("SUPABASE_URL") ? "set" : "missing (admin sign-in)"],
  ["SUPABASE_ANON_KEY", has("SUPABASE_ANON_KEY"), has("SUPABASE_ANON_KEY") ? "set" : "missing (admin sign-in)"],
];
for (const [name, ok, note] of rows) console.log(`${ok ? "ok     " : "MISSING"}  ${name.padEnd(18)} ${note}`);

const database = supabaseUp && has("DATABASE_URL");
const e2e = database && mailboxUp && has("SUPABASE_URL") && has("SUPABASE_ANON_KEY");
console.log("\nThese checks can run here:");
console.log("  yes  npm run lint, npm run typecheck, npm test (no database needed)");
console.log(`  ${database ? "yes " : "NO  "} npm run build, npm run dev (they read the catalogue)${database ? "" : " — start Supabase first"}`);
console.log(`  ${e2e ? "yes " : "NO  "} npm run test:e2e${e2e ? "" : " — needs the stack above, its mailbox and both Supabase variables"}`);
