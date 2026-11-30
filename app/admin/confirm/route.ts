import { NextResponse, type NextRequest } from "next/server";
import { isApprovedAdmin } from "@/lib/admin";
import { INVENTORY_PATH, SIGN_IN_PATH } from "@/lib/admin-paths";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the emailed sign-in link lands. It trades the link's one-time code for a session cookie,
 * then checks the address is in `admins`. Anyone else is signed straight back out: a session alone opens nothing (see
 * requireAdmin in lib/admin.ts), but there is no reason to keep it.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");

  const supabase = await createClient();
  let signedInAs: string | undefined;
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) signedInAs = data.user?.email;
  }

  if (signedInAs && (await isApprovedAdmin(signedInAs))) {
    return NextResponse.redirect(new URL(INVENTORY_PATH, request.url));
  }

  if (signedInAs) await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL(`${SIGN_IN_PATH}?error=link`, request.url));
}
