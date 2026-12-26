"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Below `lg` the details are under the list, so choosing something there brings them into view.
 * Give it a `key` for each thing shown.
 */
export function RevealDetails({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(min-width: 64rem)").matches) return;
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <div ref={ref} tabIndex={-1} className="flex max-w-[420px] scroll-mt-6 flex-col gap-6 outline-none">
      {children}
    </div>
  );
}
