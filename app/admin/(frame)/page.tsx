import Link from "next/link";
import { Suspense, cache } from "react";
import { AdminColumns } from "@/components/AdminColumns";
import { Eyebrow } from "@/components/Eyebrow";
import { PlaceholderBar } from "@/components/Loading";
import { OrderSummaries } from "@/components/OrderSummaries";
import { TextLink } from "@/components/TextLink";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH, ORDERS_PATH } from "@/lib/admin-paths";
import { formatPrice, pluralize } from "@/lib/format";
import { getOverview, type ProductToSee } from "@/lib/orders/admin";

/** Read once for both columns. The gate is here, not in the page, so the heading renders at once. */
const readOverview = cache(async () => {
  await requireAdmin();
  return getOverview();
});

export default function OverviewPage() {
  return (
    <AdminColumns
      details={
        <Suspense fallback={null}>
          <NeedsAttention />
        </Suspense>
      }
    >
      <div className="flex flex-col gap-12">
        <section className="flex flex-col gap-5">
          <Eyebrow line>Charlotte&rsquo;s admin</Eyebrow>
          <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
            Your <em className="text-rose">Overview</em>
          </h1>
        </section>
        <Suspense fallback={<PlaceholderBar className="h-12 w-72" />}>
          <SalesAndOrders />
        </Suspense>
      </div>
    </AdminColumns>
  );
}

function Total({ label, cents, orders }: { label: string; cents: number; orders: number }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="text-xs font-medium tracking-[0.24em] text-muted uppercase">{label}</p>
      <p className="font-serif text-[48px] leading-none">{formatPrice(cents)}</p>
      <p className="text-[13px] font-light text-muted">{pluralize(orders, "Order", "Orders")}</p>
    </div>
  );
}

async function SalesAndOrders() {
  const { sales, recent } = await readOverview();
  return (
    <>
      <section aria-labelledby="sales" className="flex flex-col gap-5">
        <h2 id="sales" className="font-serif text-[28px] leading-[1.05] font-normal">
          Sales
        </h2>
        <div className="grid grid-cols-2 gap-6">
          <Total label="All sales" cents={sales.allCents} orders={sales.allCount} />
          <Total label="Last 7 days" cents={sales.weekCents} orders={sales.weekCount} />
        </div>
        <p className="text-[13px] font-light text-muted">
          Cancelled Orders are left out. Orders made by visitors are deleted after 30 days.
        </p>
      </section>

      <section aria-labelledby="recent" className="flex flex-col gap-5">
        <h2 id="recent" className="font-serif text-[28px] leading-[1.05] font-normal">
          Recent Orders
        </h2>
        {recent.length === 0 ? (
          <p className="text-[15px] font-light text-muted">There are no Orders yet.</p>
        ) : (
          <OrderSummaries label="Recent Orders" orders={recent} />
        )}
        <TextLink href={ORDERS_PATH} className="inline-flex h-11 items-center self-start">
          All Orders
        </TextLink>
      </section>
    </>
  );
}

function Products({ title, products, none }: { title: string; products: ProductToSee[]; none: string }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="text-xs font-medium tracking-[0.24em] text-muted uppercase">{title}</h3>
      {products.length === 0 ? (
        <p className="text-[15px] font-light text-muted">{none}</p>
      ) : (
        <ul className="flex flex-col border-b border-line">
          {products.map((product) => (
            <li key={product.id} className="border-t border-line">
              <Link
                href={`${INVENTORY_PATH}/${product.id}`}
                className="flex min-h-12 items-center justify-between gap-3 py-2 text-[15px] transition-colors hover:text-rose"
              >
                <span className="min-w-0 break-words">{product.name}</span>
                {product.hidden && <span className="text-[13px] font-light text-muted">Hidden</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function NeedsAttention() {
  const { soldOut, samplePrice } = await readOverview();
  return (
    <div className="flex max-w-[420px] flex-col gap-8">
      <h2 className="font-serif text-[28px] leading-[1.05] font-normal">Needs attention</h2>
      <Products title="Sold out" products={soldOut} none="Nothing is Sold out." />
      <Products title="Sample price" products={samplePrice} none="Every price is confirmed." />
    </div>
  );
}
