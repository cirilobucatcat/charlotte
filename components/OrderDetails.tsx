import { FULFILMENT_LABELS } from "@/lib/bag";
import { formatDate, formatPrice } from "@/lib/format";
import type { AdminOrder } from "@/lib/orders/admin";
import { SHOP_TIME_ZONE, formatWindow } from "@/lib/schedule";
import { OrderActions } from "./OrderActions";
import { StagePill } from "./OrderSummaries";
import { RevealDetails } from "./RevealDetails";

const placedAt = new Intl.DateTimeFormat("en-GB", {
  timeZone: SHOP_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const heading = "text-xs font-medium tracking-[0.24em] text-muted uppercase";

/** One Order in full, as it was paid for, with the steps an Admin can take next. */
export function OrderDetails({ order }: { order: AdminOrder }) {
  return (
    <RevealDetails key={order.number}>
      <div className="flex flex-col items-start gap-3">
        <h2 className="font-serif text-[40px] leading-none font-normal">Order {order.number}</h2>
        <StagePill stage={order.stage} />
        <p className="text-[13px] font-light text-muted">
          Placed {placedAt.format(order.createdAt)}
          {order.isSample && ". A made-up sample Order: nothing was paid."}
        </p>
      </div>

      <OrderActions
        orderId={order.id}
        number={order.number}
        stage={order.stage}
        isSample={order.isSample}
        refundStarted={order.refundRequestedAt !== null}
      />

      <section className="flex flex-col gap-2 border-t border-line pt-5">
        <h3 className={heading}>Customer</h3>
        <p className="text-[15px] break-words">{order.customerName}</p>
        <p className="text-[15px] font-light break-words">{order.email}</p>
        <p className="text-[15px] font-light">{order.phone}</p>
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-5">
        <h3 className={heading}>{FULFILMENT_LABELS[order.fulfilment]}</h3>
        <p className="text-[15px]">
          {formatDate(order.date)} · {formatWindow(order.windowStart)}
        </p>
        {order.fulfilment === "delivery" && (
          <p className="text-[15px] font-light break-words whitespace-pre-line">{order.address}</p>
        )}
      </section>

      <section className="flex flex-col gap-4 border-t border-line pt-5">
        <h3 className={heading}>Order lines</h3>
        <ul aria-label="Order lines" className="flex flex-col gap-4">
          {order.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-serif text-[22px] leading-[1.05] break-words">{line.productName}</p>
                <p className="text-[13px] font-light text-muted">
                  {[line.sizeLabel, line.sizeDetail, ...line.options.map((o) => `${o.group}: ${o.option}`)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {line.message && <p className="text-[13px] font-light break-words">Message: “{line.message}”</p>}
                <p className="text-[13px] font-light text-muted">
                  {line.qty} × {formatPrice(line.unitPriceCents)}
                </p>
              </div>
              <p className="text-[15px]">{formatPrice(line.qty * line.unitPriceCents)}</p>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-2 border-t border-line pt-4 text-[15px] font-light">
          {order.fulfilment === "delivery" && (
            <div className="flex justify-between gap-4">
              <dt>Delivery</dt>
              <dd>{formatPrice(order.deliveryFeeCents)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4">
            <dt>Total</dt>
            <dd className="font-serif text-[28px] leading-none">{formatPrice(order.totalCents)}</dd>
          </div>
        </dl>
      </section>
    </RevealDetails>
  );
}
