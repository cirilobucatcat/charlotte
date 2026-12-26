import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Charlotte's admin",
  robots: { index: false, follow: false },
};

/**
 * Charlotte's admin shows none of the storefront's chrome. Signed-in pages get their frame from
 * `(frame)/layout.tsx`; the sign-in page stands on its own.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
