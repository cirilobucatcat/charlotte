import type { ReactNode } from "react";
import { PageLoading } from "./Loading";

/**
 * The middle and right of Charlotte's admin: the work in `<main>`, and the details for this screen
 * in `<aside>`. Side by side from `lg`, with the details staying in view as the work scrolls; below
 * that the details move under the work. `bar` is a strip that sticks to the bottom of the screen
 * below `lg` (the Save button), for actions that would otherwise be at the far end of the page.
 */
export function AdminColumns({ children, details, bar }: { children: ReactNode; details?: ReactNode; bar?: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-y-14 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-x-10">
      <main className="min-w-0">{children}</main>
      {details && (
        <aside
          aria-label="Details"
          className="min-w-0 max-lg:border-t max-lg:border-line max-lg:pt-8 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-48px)] lg:self-start lg:overflow-y-auto lg:border-l lg:border-line lg:py-1.5 lg:pr-1.5 lg:pl-8"
        >
          {details}
        </aside>
      )}
      {bar && <div className="sticky bottom-0 z-20 -mt-8 border-t border-line bg-ground py-3 lg:hidden">{bar}</div>}
    </div>
  );
}

/** An admin page that is still loading, in the frame's middle column. */
export function AdminPageLoading() {
  return (
    <AdminColumns>
      <PageLoading />
    </AdminColumns>
  );
}
