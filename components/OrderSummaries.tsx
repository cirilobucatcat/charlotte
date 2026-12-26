import Link from "next/link";
import { ORDERS_PATH } from "@/lib/admin-paths";
import { cn } from "@/lib/cn";
import { formatDate, formatPrice } from "@/lib/format";
import { STAGE_LABELS, type OrderStage } from "@/lib/order-stages";
import type { OrderSummary } from "@/lib/orders/admin";
import { formatWindow } from "@/lib/schedule";

export const FULFILMENT_LABELS = { collection: "Collection", delivery: "Delivery" } as const;

/** The Orders list's address, keeping the stage filter, the search and the chosen Order. */
export function ordersHref(stage: OrderStage | null, number?: number, search?: string) {
  const query = new URLSearchParams();
  if (stage) query.set("stage", stage);
  if (search) query.set("q", search);
  if (number) query.set("order", String(number));
  return query.size > 0 ? `${ORDERS_PATH}?${query}` : ORDERS_PATH;
}

/** Order stages by name, never colour alone. */
export function StagePill({ stage }: { stage: OrderStage }) {
  return (
    <span className="rounded-full border border-line px-3 py-1 text-xs font-medium tracking-[0.16em] whitespace-nowrap text-muted uppercase">
      {STAGE_LABELS[stage]}
    </span>
  );
}

/**
 * Orders as rows, each one a link (stretched over the row) to its details on the Orders screen.
 * `selected` marks the one shown there.
 */
export function OrderSummaries({
  orders,
  stage = null,
  selected,
  search,
  label,
}: {
  orders: OrderSummary[];
  stage?: OrderStage | null;
  selected?: number;
  search?: string;
  label: string;
}) {
  return (
    <ul aria-label={label} className="flex flex-col border-b border-line">
      {orders.map((order) => {
        const current = order.number === selected;
        return (
          <li
            key={order.id}
            className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line py-5"
          >
            <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
              <h3 className="font-serif text-[22px] leading-[1.05] font-normal break-words">
                <Link
                  href={ordersHref(stage, order.number, search)}
                  scroll={false}
                  aria-current={current ? "true" : undefined}
                  className={cn("transition-colors after:absolute after:inset-0 hover:text-rose", current && "text-rose")}
                >
                  Order {order.number} · {order.customerName}
                </Link>
              </h3>
              <p className="text-[13px] font-light text-muted">
                {formatDate(order.date)} · {formatWindow(order.windowStart)} · {FULFILMENT_LABELS[order.fulfilment]}
                {order.isSample && " · Sample Order"}
              </p>
            </div>
            <div className="flex items-center gap-4">
              {current && <span aria-hidden="true" className="size-2 flex-none rounded-full bg-pink" />}
              <p className="text-[17px] font-medium">{formatPrice(order.totalCents)}</p>
              <StagePill stage={order.stage} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
