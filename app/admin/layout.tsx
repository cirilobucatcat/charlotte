import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PlaceholderBar } from "@/components/Loading";
import { getAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { signOut } from "./actions";

export const metadata: Metadata = {
  title: "Inventory",
  robots: { index: false, follow: false },
};

/**
 * Inventory's own layout: no storefront header, footer, marquee or tab bar. Everything that reads
 * the session streams in behind a Suspense boundary (reading cookies makes it request-specific),
 * so these pages never inherit the storefront's static shell.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-line">
        <div className="shell flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-4 md:py-5">
          <Link
            href={INVENTORY_PATH}
            className="font-serif text-[32px] leading-none tracking-[-0.01em] transition-colors hover:text-rose"
          >
            Inventory
          </Link>
          <Suspense fallback={<SignedInAsLoading />}>
            <SignedInAs />
          </Suspense>
        </div>
      </header>
      <main id="main" className="shell py-12 md:py-[72px]">
        <Suspense fallback={null}>{children}</Suspense>
      </main>
    </>
  );
}

/** Holds the height of `SignedInAs`. Both take their own row on phones, whatever the address. */
function SignedInAsLoading() {
  return (
    <div className="flex h-11 items-center max-md:w-full">
      <PlaceholderBar className="h-3 w-56" />
    </div>
  );
}

/** The signed-in address and "Sign out". Nothing when nobody is signed in. */
async function SignedInAs() {
  const admin = await getAdmin();
  if (!admin) return null;
  return (
    <div className="flex min-w-0 items-center gap-x-5 max-md:w-full">
      <p className="min-w-0 truncate text-[15px] font-light text-muted">{admin.email}</p>
      <form action={signOut}>
        <button
          type="submit"
          className="h-11 cursor-pointer text-[13px] font-medium tracking-[0.16em] whitespace-nowrap uppercase transition-colors hover:text-rose"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
