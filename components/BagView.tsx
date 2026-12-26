"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import type { Artwork } from "@/lib/artwork";
import { resolveBag, type BagCatalogue, type Fulfilment, type ResolvedLine } from "@/lib/bag";
import { tintColor } from "@/lib/catalogue";
import { useCart } from "@/lib/cart";
import { formatPrice, pluralize } from "@/lib/format";
import { ArrowLeftIcon, ArrowRightIcon, CalendarIcon } from "./icons";
import { MiniCake } from "./illustrations/CardCake";
import { QuantityStepper } from "./QuantityStepper";
import { ScheduleFields } from "./ScheduleFields";
import { SegmentedControl } from "./SegmentedControl";

const modes: { value: Fulfilment; label: string }[] = [
  { value: "collection", label: "Collection" },
  { value: "delivery", label: "Delivery" },
];

/** How a visible Product looks in the bag: its Tint's hex colour and its mini cake. */
export type BagAppearance = Record<string, { tint: string; thumb: Artwork["thumb"]; image?: string }>;

/** Used behind the mini arch of a line whose Product is no longer shown. */
const NO_TINT = tintColor("strawberry");

const checkoutClasses =
  "mt-1.5 flex h-[58px] cursor-pointer items-center justify-center gap-3 rounded-full bg-ink text-[13px] font-medium uppercase tracking-[0.18em] text-ground transition-colors hover:bg-rose disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-ink";

function describe(parts: (string | false | undefined)[]) {
  return parts.filter(Boolean).join(" · ");
}

function BagLine({ resolved, appearance }: { resolved: ResolvedLine; appearance: BagAppearance }) {
  const { setQty, remove } = useCart();
  const { line } = resolved;
  const available = resolved.status === "available";
  const look = appearance[line.slug];
  const href = `/shop/${line.slug}`;

  const arch = (
    <span
      className="relative flex h-[104px] w-[82px] flex-none items-end justify-center overflow-hidden rounded-arch"
      style={{ backgroundColor: look?.tint ?? NO_TINT }}
    >
      {look?.image ? (
        <Image src={look.image} alt="" fill sizes="82px" className="object-cover object-bottom" />
      ) : (
        look && <MiniCake {...look.thumb} className="mb-2 h-auto w-[66px]" />
      )}
    </span>
  );

  const details = available
    ? describe([
        resolved.size.label,
        ...resolved.optionNames,
        line.message && `“${line.message}”`,
      ])
    : describe([line.message && `“${line.message}”`]);

  return (
    <li className="flex gap-4 border-t border-line py-[18px]">
      {available ? (
        <Link href={href} tabIndex={-1} aria-hidden="true" className="flex-none">
          {arch}
        </Link>
      ) : (
        <span aria-hidden="true" className="flex-none opacity-60">
          {arch}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-serif text-[22px] leading-[1.05] font-normal">
            {available ? (
              <Link href={href} className="transition-colors hover:text-rose">
                {line.name}
              </Link>
            ) : (
              line.name
            )}
          </h2>
          {available && <span className="text-[15px] font-medium">{formatPrice(resolved.totalCents)}</span>}
        </div>
        {!available && <p className="text-[13px] leading-normal font-medium text-ink">No longer available</p>}
        {details && <p className="text-[13px] leading-normal font-light text-muted">{details}</p>}
        <div className="mt-1.5 flex items-center justify-between gap-3">
          {available ? (
            <QuantityStepper size="sm" value={line.qty} onChange={(qty) => setQty(line.id, qty)} label={line.name} />
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={() => remove(line.id)}
            className="h-11 cursor-pointer text-[11px] font-medium uppercase tracking-[0.16em] text-muted underline underline-offset-4 transition-colors hover:text-rose"
          >
            Remove<span className="sr-only"> {line.name}</span>
          </button>
        </div>
      </div>
    </li>
  );
}

/** The bag, built from the mobile reference; on desktop the summary becomes a right-hand card. */
export function BagView({ catalogue, appearance }: { catalogue: BagCatalogue; appearance: BagAppearance }) {
  const { items, mode, setMode, count, hydrated } = useCart();
  const delivery = mode === "delivery";
  const { lines, subtotalCents, feeCents, totalCents } = useMemo(
    () => resolveBag(items, catalogue, mode),
    [items, catalogue, mode],
  );
  const canCheckout = lines.some((l) => l.status === "available");

  return (
    <div className="shell pt-3.5 md:pt-8 md:pb-[120px]">
      <div className="grid grid-cols-[44px_1fr_44px] items-center">
        <Link href="/" aria-label="Back to the shop" className="flex size-11 items-center transition-colors hover:text-rose">
          <ArrowLeftIcon size={22} />
        </Link>
        <span className="text-center text-[11px] font-medium uppercase tracking-[0.22em] text-muted">
          {hydrated ? pluralize(count, "item", "items") : " "}
        </span>
      </div>

      <div className="mt-5 grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] md:gap-x-16 lg:gap-x-24">
        <div className="flex min-w-0 flex-col gap-5">
          <h1 className="font-serif text-[52px] leading-[0.95] font-normal tracking-[-0.02em]">
            Your <em className="text-rose">bag</em>
          </h1>

          <SegmentedControl label="Collection or delivery" options={modes} value={mode} onChange={setMode} />

          {hydrated && items.length > 0 && (
            <ul className="flex flex-col">
              {lines.map((resolved) => (
                <BagLine key={resolved.line.id} resolved={resolved} appearance={appearance} />
              ))}
            </ul>
          )}

          {hydrated && items.length === 0 && (
            <div className="flex flex-col items-center gap-3 border-t border-line py-6 text-center">
              <p className="font-serif text-[28px]">Your bag is empty</p>
              <Link
                href="/#shop"
                className="text-xs font-medium uppercase tracking-[0.18em] underline underline-offset-4 transition-colors hover:text-rose"
              >
                Discover the collection
              </Link>
            </div>
          )}

          <section aria-labelledby="bag-time" className="flex flex-col gap-4 border-y border-line py-[18px]">
            <h2 id="bag-time" className="flex items-center gap-3.5 text-[11px] font-medium uppercase tracking-[0.18em]">
              <CalendarIcon size={22} />
              {delivery ? "Delivery time" : "Collection time"}
            </h2>
            <ScheduleFields />
          </section>
        </div>

        <aside
          aria-label="Order summary"
          className="sticky bottom-[82px] z-10 -mx-(--gutter) mt-1 flex flex-col gap-2.5 rounded-t-[28px] bg-pink px-[22px] pt-[26px] pb-7 text-ink md:top-[calc(var(--header-h)+2rem)] md:bottom-auto md:mx-0 md:mt-[72px] md:rounded-[28px] md:p-8"
        >
          <div className="flex justify-between text-[15px]">
            <span>Subtotal</span>
            <span>{formatPrice(subtotalCents)}</span>
          </div>
          <div className="flex justify-between text-[15px]">
            <span>{delivery ? "Delivery" : "Collection"}</span>
            <span>{delivery ? formatPrice(feeCents) : "Complimentary"}</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-ink/25 pt-2.5">
            <span className="text-xs font-medium uppercase tracking-[0.2em]">Total</span>
            <span className="font-serif text-[38px] leading-none">{formatPrice(totalCents)}</span>
          </div>
          {canCheckout ? (
            <Link href="/checkout" className={checkoutClasses}>
              Checkout
              <ArrowRightIcon size={18} />
            </Link>
          ) : (
            <button type="button" disabled className={checkoutClasses}>
              Checkout
              <ArrowRightIcon size={18} />
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
