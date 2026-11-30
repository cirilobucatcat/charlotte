import Link from "next/link";
import { getArtwork } from "@/lib/artwork";
import { defaultOptions, fromPriceCents, tintColor, type CatalogueProduct } from "@/lib/catalogue";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ProductMedia } from "./ProductMedia";
import { QuickAddButton } from "./AddToBag";

/**
 * Product card. Desktop: badge, 28px title with price, notes and an outline
 * "Add to bag". Mobile: compact 2-up card with a "+" button on the arch.
 * A Sold out Product shows a "Sold out" badge in place of its usual one.
 */
export function ProductCard({ product, showAdd = true }: { product: CatalogueProduct; showAdd?: boolean }) {
  const href = `/shop/${product.slug}`;
  const soldOut = product.status === "sold-out";
  const badge = soldOut ? "Sold out" : product.badge;
  const darkBadge = soldOut || getArtwork(product.slug).badgeTone === "dark";
  const quickAdd = {
    slug: product.slug,
    name: product.name,
    sizeId: product.sizes[0].id,
    options: defaultOptions(product.choiceGroups),
    soldOut,
  };

  return (
    <article className="group flex flex-col gap-2.5 md:gap-4.5">
      <div className="relative">
        <Link href={href} aria-label={badge ? `${product.name}, ${badge}` : product.name} className="block">
          <ProductMedia
            slug={product.slug}
            tint={tintColor(product.tint)}
            image={product.photos[0]?.url}
            alt={product.photos[0]?.alt}
            className="transition-transform duration-600 ease-lift motion-safe:group-hover:-translate-y-1.5"
          />
          {badge && (
            <span
              className={cn(
                "absolute bottom-3.5 left-3.5 rounded-full px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.18em]",
                // Phones show only the Sold out badge; the others stay desktop-only.
                !soldOut && "hidden md:block",
                darkBadge ? "bg-ink text-ground" : "bg-ground text-ink",
              )}
            >
              {badge}
            </span>
          )}
        </Link>
        {showAdd && <QuickAddButton {...quickAdd} variant="icon" className="absolute right-2 bottom-2 md:hidden" />}
      </div>

      <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-3">
        <h3 className="font-serif text-[21px] leading-[1.05] font-normal md:text-[28px]">
          <Link href={href} className="transition-colors hover:text-rose">
            {product.name}
          </Link>
        </h3>
        <span className="text-sm font-medium md:text-[17px]">
          {product.sizes.length > 1 && <span className="sr-only">From </span>}
          {formatPrice(fromPriceCents(product.sizes))}
        </span>
      </div>

      <p className="-mt-2 hidden text-xs font-medium uppercase tracking-[0.14em] text-muted md:block">
        {product.notes}
      </p>

      {showAdd && (
        <div className="hidden flex-col md:flex">
          <QuickAddButton {...quickAdd} variant="outline" />
        </div>
      )}
    </article>
  );
}
