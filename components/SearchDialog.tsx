"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { pluralize } from "@/lib/format";
import { searchProducts, type SearchEntry } from "@/lib/search";
import { CloseIcon, SearchIcon } from "./icons";
import { ProductThumb } from "./ProductThumb";
import { TextField } from "./TextField";

const OpenSearch = createContext<(() => void) | null>(null);

/** Opens the shop's search. For the Search buttons in the header and the tab bar. */
export function useOpenSearch() {
  const open = useContext(OpenSearch);
  if (!open) throw new Error("Wrap the storefront in <SearchProvider>.");
  return open;
}

/** The header's Search button (the tab bar has its own below 768px). */
export function SearchButton({ className }: { className?: string }) {
  const open = useOpenSearch();
  return (
    <button type="button" aria-label="Search" aria-haspopup="dialog" onClick={open} className={className}>
      <SearchIcon />
    </button>
  );
}

/**
 * The shop's search: one modal <dialog> (which holds focus and closes on Escape), with results
 * under the field as the Customer types. `entries` come from the server and hold only what the
 * shop may show. Enter moves to the first result; Tab moves through them.
 */
export function SearchProvider({ entries, children }: { entries: SearchEntry[]; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const typed = query.trim() !== "";
  const found = searchProducts(entries, query);

  function open() {
    dialog.current?.showModal();
    field.current?.focus();
  }
  const close = () => dialog.current?.close();

  // Going back or forward, or leaving the storefront's pages, must not leave it open on top.
  useEffect(() => {
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);
  useLayoutEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, []);

  return (
    <OpenSearch value={open}>
      {children}
      <dialog
        ref={dialog}
        aria-label="Search"
        onClose={() => setQuery("")}
        className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-ground p-0 text-ink backdrop:bg-ink/30 md:mx-auto md:h-auto md:max-h-[80dvh] md:max-w-[720px] md:rounded-b-[28px]"
      >
        <div className="flex h-full max-h-[inherit] flex-col gap-5 px-(--gutter) pt-3.5 pb-8 md:px-8 md:pt-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-[32px] leading-none font-normal">
              Find a <em className="text-rose">favourite</em>
            </h2>
            <button
              type="button"
              aria-label="Close search"
              onClick={close}
              className="flex size-11 cursor-pointer items-center justify-end"
            >
              <CloseIcon size={24} />
            </button>
          </div>

          <search className="flex flex-col">
            <TextField
              ref={field}
              label="Search the shop"
              type="search"
              autoComplete="off"
              enterKeyHint="search"
              placeholder="A cake, an ingredient or an occasion"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                results.current?.querySelector("a")?.focus();
              }}
            />
          </search>

          <p role="status" className={cn("text-[13px] font-light text-muted", !typed && "sr-only")}>
            {typed &&
              (found.length === 0
                ? "Nothing found. Try an ingredient or an occasion."
                : pluralize(found.length, "result", "results"))}
          </p>

          {/* The padding leaves room for the focus ring inside the scrolling area. */}
          <div className="-mx-2 min-h-0 overflow-y-auto px-2 pb-2">
            {found.length > 0 && (
              <ul ref={results} aria-label="Results" className="flex flex-col border-b border-line">
                {found.map((product) => (
                  <li key={product.slug} className="border-t border-line">
                    <Link
                      href={`/shop/${product.slug}`}
                      onClick={close}
                      className="group flex items-center gap-4 py-3"
                    >
                      <ProductThumb slug={product.slug} tint={product.tint} image={product.image} />
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-serif text-[22px] leading-[1.05] transition-colors group-hover:text-rose">
                          {product.name}
                        </span>
                        <span className="text-[13px] font-light text-muted">{product.notes || product.category.name}</span>
                        {product.soldOut && (
                          <span className="self-start rounded-full bg-ink px-3 py-1 text-[11px] font-medium tracking-[0.18em] text-ground uppercase">
                            Sold out
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </OpenSearch>
  );
}
