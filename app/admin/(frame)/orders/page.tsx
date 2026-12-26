import Link from "next/link";
import { Suspense } from "react";
import { AdminColumns } from "@/components/AdminColumns";
import { Eyebrow } from "@/components/Eyebrow";
import { PlaceholderBar } from "@/components/Loading";
import { OrderDetails } from "@/components/OrderDetails";
import { OrderSummaries, ordersHref } from "@/components/OrderSummaries";
import { requireAdmin } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { ORDER_STAGES, STAGE_LABELS, isOrderStage, type OrderStage } from "@/lib/order-stages";
import { getOrder, listOrders } from "@/lib/orders/admin";

type Search = PageProps<"/admin/orders">["searchParams"];

/** The filter and the chosen Order are in the address, so both survive a reload and can be linked to. */
async function chosen(searchParams: Search) {
  const { stage, order } = await searchParams;
  return { stage: isOrderStage(stage) ? stage : null, number: typeof order === "string" ? Number(order) : null };
}

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <AdminColumns
      details={
        <Suspense fallback={null}>
          <Details searchParams={searchParams} />
        </Suspense>
      }
    >
      <div className="flex flex-col gap-10">
        <section className="flex flex-col gap-5">
          <Eyebrow line>Charlotte&rsquo;s admin</Eyebrow>
          <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
            Your <em className="text-rose">Orders</em>
          </h1>
          <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
            Newest first. Choose one to see it and move it along.
          </p>
        </section>
        <Suspense fallback={<PlaceholderBar className="h-11 w-72" />}>
          <List searchParams={searchParams} />
        </Suspense>
      </div>
    </AdminColumns>
  );
}

function Filter({ stage, number }: { stage: OrderStage | null; number: number | null }) {
  return (
    <nav aria-label="Filter by Order stage">
      <ul className="flex flex-wrap gap-2">
        {[null, ...ORDER_STAGES].map((option) => {
          const active = option === stage;
          return (
            <li key={option ?? "all"}>
              <Link
                href={ordersHref(option, number ?? undefined)}
                scroll={false}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex h-11 items-center rounded-full border px-5 text-xs font-medium tracking-[0.16em] uppercase transition-colors",
                  active ? "border-ink bg-ink text-ground" : "border-line hover:border-ink",
                )}
              >
                {option ? STAGE_LABELS[option] : "All"}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

async function List({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const { stage, number } = await chosen(searchParams);
  const orders = await listOrders(stage);
  return (
    <div className="flex flex-col gap-6">
      <Filter stage={stage} number={number} />
      {orders.length === 0 ? (
        <p className="border-t border-line py-5 text-[15px] font-light text-muted">
          {stage ? `No Orders are ${STAGE_LABELS[stage]}.` : "There are no Orders yet."}
        </p>
      ) : (
        <OrderSummaries label="Orders" orders={orders} stage={stage} selected={number ?? undefined} />
      )}
    </div>
  );
}

async function Details({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const { number } = await chosen(searchParams);
  const order = number === null ? null : await getOrder(number);
  if (order) return <OrderDetails order={order} />;
  return (
    <p className="text-[15px] font-light text-muted">
      {number === null ? "Choose an Order to see it here." : "This Order no longer exists."}
    </p>
  );
}
