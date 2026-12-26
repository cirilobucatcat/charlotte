import { FULFILMENT_LABELS, type Fulfilment } from "@/lib/bag";
import { formatPrice } from "@/lib/format";

/**
 * Subtotal, the Collection or delivery line and the total, for the pink panel of the Bag, checkout
 * and the confirmation page. The panel itself is the parent's, spacing these 10px apart.
 */
export function OrderTotals({
  fulfilment,
  subtotalCents,
  feeCents,
  totalCents,
  totalLabel = "Total",
}: {
  fulfilment: Fulfilment;
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  totalLabel?: string;
}) {
  return (
    <>
      <div className="flex justify-between text-[15px]">
        <span>Subtotal</span>
        <span>{formatPrice(subtotalCents)}</span>
      </div>
      <div className="flex justify-between text-[15px]">
        <span>{FULFILMENT_LABELS[fulfilment]}</span>
        <span>{fulfilment === "delivery" ? formatPrice(feeCents) : "Complimentary"}</span>
      </div>
      <div className="flex items-baseline justify-between border-t border-ink/25 pt-2.5">
        <span className="text-xs font-medium uppercase tracking-[0.2em]">{totalLabel}</span>
        <span className="font-serif text-[38px] leading-none">{formatPrice(totalCents)}</span>
      </div>
    </>
  );
}
