import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AdminHeader } from "@/components/AdminHeader";
import { AdminMenu, AdminNav, SectionList } from "@/components/AdminNav";
import { PlaceholderBar } from "@/components/Loading";
import { getAdmin } from "@/lib/admin";
import { signOut } from "../actions";

const headerLink =
  "flex h-11 cursor-pointer items-center text-[13px] font-medium tracking-[0.16em] whitespace-nowrap uppercase transition-colors hover:text-rose";

/**
 * The frame of every signed-in admin page: header, navigation on the left, the page's work and
 * details (`AdminColumns`), and a slim footer. Everything that reads the session streams in behind
 * a Suspense boundary (reading cookies makes it request-specific), so these pages never inherit the
 * storefront's static shell. The frame is not the gate: every page calls `requireAdmin()` itself.
 */
export default function AdminFrameLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-xs focus:font-medium focus:tracking-[0.16em] focus:text-ground focus:uppercase"
      >
        Skip to content
      </a>
      <AdminHeader
        menu={
          // The current section comes from the address, which a Product's page only knows per request.
          <Suspense fallback={<span aria-hidden="true" className="size-11 md:hidden" />}>
            <AdminMenu />
          </Suspense>
        }
      >
        <Link href="/" className={headerLink}>
          View shop
        </Link>
        <Suspense fallback={<SignedInAsLoading />}>
          <SignedInAs />
        </Suspense>
      </AdminHeader>

      <div className="shell flex-1 md:grid md:grid-cols-[152px_minmax(0,1fr)] md:gap-x-8 lg:gap-x-10">
        <div className="pt-12 max-md:hidden">
          <Suspense fallback={<SectionList current={null} />}>
            <AdminNav />
          </Suspense>
        </div>
        {/* The skip link's target. A page adds `<main>` and `<aside>` inside it (AdminColumns). */}
        <div id="main" tabIndex={-1} className="min-w-0 py-10 outline-none md:py-12">
          <Suspense fallback={null}>{children}</Suspense>
        </div>
      </div>

      <footer className="border-t border-line">
        <p className="shell py-4 text-[13px] font-light text-muted">
          Charlotte is a concept shop. No real orders or payments.
        </p>
      </footer>
    </div>
  );
}

/** Holds the height of `SignedInAs`. */
function SignedInAsLoading() {
  return (
    <div className="flex h-11 min-w-0 items-center max-md:flex-1 max-md:justify-end">
      <PlaceholderBar className="h-3 w-48" />
    </div>
  );
}

/** The signed-in address and "Sign out". Nothing when nobody is signed in. */
async function SignedInAs() {
  const admin = await getAdmin();
  if (!admin) return null;
  return (
    <div className="flex min-w-0 items-center gap-x-5 max-md:flex-1 max-md:justify-between">
      <p className="min-w-0 truncate text-[15px] font-light text-muted">{admin.email}</p>
      <form action={signOut}>
        <button type="submit" className={headerLink}>
          Sign out
        </button>
      </form>
    </div>
  );
}
