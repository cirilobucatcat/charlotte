import Link from "next/link";
import type { ReactNode } from "react";
import { INVENTORY_PATH } from "@/lib/admin-paths";

/**
 * The header of Charlotte's admin. `menu` sits before the title (the phone's Menu button);
 * `children` are the links and the session on the right, a row of their own on phones.
 */
export function AdminHeader({ menu, children }: { menu?: ReactNode; children?: ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="shell flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-4 md:py-5">
        <div className="flex min-h-11 items-center gap-2">
          {menu}
          {/* The apostrophe is the typed one, so the name reads the same everywhere. */}
          <Link
            href={INVENTORY_PATH}
            className="flex min-h-11 items-center font-serif text-[28px] leading-none tracking-[-0.01em] transition-colors hover:text-rose md:text-[32px]"
          >
            {"Charlotte's admin"}
          </Link>
        </div>
        {children && <div className="flex min-w-0 items-center justify-end gap-x-5 max-md:w-full">{children}</div>}
      </div>
    </header>
  );
}
