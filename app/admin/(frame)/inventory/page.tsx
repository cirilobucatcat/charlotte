import { Suspense, cache } from "react";
import { AdminColumns } from "@/components/AdminColumns";
import { ButtonLink } from "@/components/Button";
import { Eyebrow } from "@/components/Eyebrow";
import { PlaceholderBar } from "@/components/Loading";
import { ProductDetails, ProductList, ProductSelection } from "@/components/ProductList";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { getInventory } from "@/lib/inventory-data";

export default function InventoryPage() {
  return (
    <ProductSelection>
      <AdminColumns
        details={
          <Suspense fallback={null}>
            <Details />
          </Suspense>
        }
      >
        <div className="flex flex-col gap-12">
          <section className="flex flex-col gap-5">
            <Eyebrow line>Inventory</Eyebrow>
            <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
              Your <em className="text-rose">Products</em>
            </h1>
            <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
              Every Product, by Category. Choose one to see it and change its Status. The shop updates straight away.
            </p>
            <ButtonLink href={`${INVENTORY_PATH}/new`} className="self-start">
              New Product
            </ButtonLink>
          </section>

          <Suspense fallback={<InventoryListLoading />}>
            <InventoryList />
          </Suspense>
        </div>
      </AdminColumns>
    </ProductSelection>
  );
}

/**
 * Every Category and its Products, read once for the list and the details. The gate is here, not in
 * the page, so the heading stays in the static shell.
 */
const readInventory = cache(async () => {
  await requireAdmin();
  return getInventory();
});

async function InventoryList() {
  return <ProductList categories={await readInventory()} />;
}

async function Details() {
  const categories = await readInventory();
  return <ProductDetails products={categories.flatMap((category) => category.products)} />;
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
            <div className="flex h-11 items-center">
              <PlaceholderBar className="h-3 w-28" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
