"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { ADMIN_SECTIONS, currentSection, type AdminSection } from "@/lib/admin-paths";
import { cn } from "@/lib/cn";
import { CloseIcon, MenuIcon } from "./icons";

/**
 * The navigation of Charlotte's admin, from `ADMIN_SECTIONS`. The current section carries
 * `aria-current="page"` and a pink dot. `current` is null while the address is not yet known.
 */
export function SectionList({ current, onNavigate }: { current: AdminSection | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="Sections">
      <ul className="flex flex-col border-b border-line">
        {ADMIN_SECTIONS.map(({ href, label }) => {
          const active = label === current;
          return (
            <li key={href} className="border-t border-line">
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center justify-between gap-3 text-[13px] tracking-[0.16em] uppercase transition-colors hover:text-rose",
                  active ? "font-medium" : "font-normal text-muted",
                )}
              >
                {label}
                {active && <span aria-hidden="true" className="size-2 flex-none rounded-full bg-pink" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The navigation down the left side, from `md` up. */
export function AdminNav() {
  return <SectionList current={currentSection(usePathname())} />;
}

/** Below `md`: a "Menu" button and a full-height sheet holding the same navigation. */
export function AdminMenu() {
  const current = currentSection(usePathname());
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  // Pages stay mounted but hidden (<Activity>): an open menu must not be there on the way back.
  useLayoutEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="flex size-11 cursor-pointer items-center justify-start md:hidden"
      >
        <MenuIcon size={24} />
      </button>

      <dialog
        ref={dialog}
        aria-label="Menu"
        className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-ground p-0 text-ink backdrop:bg-ink/30"
      >
        <div className="shell flex flex-col gap-8 pt-4 pb-10">
          <div className="flex items-center justify-between">
            <span className="font-serif text-[28px] leading-none">Charlotte&rsquo;s admin</span>
            <button
              type="button"
              aria-label="Close menu"
              onClick={close}
              className="flex size-11 cursor-pointer items-center justify-end"
            >
              <CloseIcon size={24} />
            </button>
          </div>
          <SectionList current={current} onNavigate={close} />
        </div>
      </dialog>
    </>
  );
}
