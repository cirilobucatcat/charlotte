import Link from "next/link";
import { Suspense } from "react";
import { moveProductAction } from "@/app/admin/inventory/actions";
import { ButtonLink } from "@/components/Button";
import { Eyebrow } from "@/components/Eyebrow";
import { PlaceholderBar } from "@/components/Loading";
import { MoveButtons } from "@/components/MoveButtons";
import { ProductThumb } from "@/components/ProductThumb";
import { StatusControl } from "@/components/StatusControl";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { formatPrice } from "@/lib/format";
import type { InventoryProduct } from "@/lib/inventory";
import { getInventory } from "@/lib/inventory-data";

export default function InventoryPage() {
  return (
    <div className="flex flex-col gap-12 md:gap-[72px]">
      <section className="flex flex-col gap-5">
        <Eyebrow line>Products and Categories</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
          Your <em className="text-rose">Inventory</em>
        </h1>
        <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
          Every Product, by Category. Change a Status with one tap and the shop updates straight away.
        </p>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <ButtonLink href={`${INVENTORY_PATH}/new`}>New Product</ButtonLink>
          <ButtonLink href={`${INVENTORY_PATH}/categories`} variant="outline">
            Categories
          </ButtonLink>
        </div>
      </section>

      <Suspense fallback={<InventoryListLoading />}>
        <InventoryList />
      </Suspense>
    </div>
  );
}

/** Every Category and its Products. The gate is here, not in the page, so the heading above stays in the static shell. */
async function InventoryList() {
  await requireAdmin();
  const categories = await getInventory();

  return (
    <>
      {categories.length === 0 && <p className="text-[15px] font-light text-muted">There are no Categories yet.</p>}

      {categories.map((category) => (
        <section key={category.id} aria-labelledby={`category-${category.id}`} className="flex flex-col">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-5">
            <h2 id={`category-${category.id}`} className="font-serif text-[28px] leading-[1.05] font-normal">
              {category.name}
            </h2>
            {category.hidden && (
              <span className="rounded-full border border-line px-3 py-1 text-xs font-medium tracking-[0.16em] text-muted uppercase">
                Hidden
              </span>
            )}
          </div>
          {category.products.length === 0 ? (
            <p className="border-t border-line py-5 text-[15px] font-light text-muted">No Products in this Category.</p>
          ) : (
            <ul className="flex flex-col border-b border-line">
              {category.products.map((product, i) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  inHiddenCategory={category.hidden}
                  isFirst={i === 0}
                  isLast={i === category.products.length - 1}
                />
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

/** Stands in for the list while it loads: a Category heading and three Product rows, each the height of a real one. */
function InventoryListLoading() {
  return (
    <div role="status" className="flex flex-col">
      <span className="sr-only">Loading</span>
      <PlaceholderBar className="mb-5 h-7 w-48" />
      <div className="flex flex-col border-b border-line">
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="flex flex-col gap-4 border-t border-line py-5 md:flex-row md:items-center md:justify-between md:gap-8"
          >
            <div className="flex items-center gap-4">
              <span aria-hidden="true" className="h-20 w-16 flex-none rounded-arch bg-line" />
              <div className="flex flex-col gap-3">
                <PlaceholderBar className="h-5 w-48" />
                <PlaceholderBar className="h-3 w-24" />
              </div>
            </div>
            <div className="flex flex-col gap-3 md:w-[360px] md:flex-none">
              <div className="flex h-11 items-center">
                <PlaceholderBar className="h-3 w-28" />
              </div>
              <span aria-hidden="true" className="block h-[54px] rounded-full border border-line" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function priceLine(product: InventoryProduct) {
  if (product.fromPriceCents === null) return "No Sizes yet";
  const price = formatPrice(product.fromPriceCents);
  return product.sizeCount > 1 ? `From ${price}` : price;
}

/** The name is the row's link (stretched over the row); the Status control sits above it. */
function ProductRow({
  product,
  inHiddenCategory,
  isFirst,
  isLast,
}: {
  product: InventoryProduct;
  inHiddenCategory: boolean;
  isFirst: boolean;
  isLast: boolean;
}) {
  return (
    <li className="relative flex flex-col gap-4 border-t border-line py-5 md:flex-row md:items-center md:justify-between md:gap-8">
      <div className="flex min-w-0 items-center gap-4">
        <ProductThumb slug={product.slug} tint={product.tint} image={product.photoUrl} />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-serif text-[22px] leading-[1.05] font-normal">
            <Link
              href={`${INVENTORY_PATH}/${product.id}`}
              className="transition-colors after:absolute after:inset-0 hover:text-rose"
            >
              {product.name}
            </Link>
          </h3>
          <p className="text-[15px] font-normal">
            {priceLine(product)}
            {product.fromIsSample && <span className="ml-2 text-[13px] font-light text-muted">Sample price</span>}
          </p>
          {inHiddenCategory && <p className="text-[13px] font-light text-muted">In a hidden Category, so not in the shop</p>}
        </div>
      </div>
      <div className="relative z-10 flex flex-col gap-3 md:w-[360px] md:flex-none">
        <MoveButtons id={product.id} name={product.name} action={moveProductAction} isFirst={isFirst} isLast={isLast} />
        <StatusControl productId={product.id} productName={product.name} status={product.status} />
      </div>
    </li>
  );
}
