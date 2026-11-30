import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { CATALOGUE_TAG } from "@/lib/catalogue";

/**
 * Refreshes the cached catalogue. It exists for the browser tests, which change
 * data directly in the database. It answers 404 unless REVALIDATE_TOKEN is set
 * and the request carries it in `x-revalidate-token`, so it is off in production
 * unless someone turns it on.
 */
export async function POST(request: Request) {
  const expected = process.env.REVALIDATE_TOKEN;
  const given = request.headers.get("x-revalidate-token") ?? "";
  const ok =
    !!expected && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return new Response("Not found", { status: 404 });

  // `expire: 0` drops the cached data now, instead of serving it stale while it refreshes.
  revalidateTag(CATALOGUE_TAG, { expire: 0 });
  return Response.json({ revalidated: true });
}
