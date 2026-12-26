import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Eyebrow } from "@/components/Eyebrow";
import { OrderPlaced } from "@/components/OrderPlaced";
import { TextLink } from "@/components/TextLink";
import { formatDate, formatPrice } from "@/lib/format";
import { getOrderByToken } from "@/lib/orders/checkout";
import { formatWindow } from "@/lib/schedule";

// The address is the only key to the Order: keep it out of search engines and Referer headers.
export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function OrderPage({ params }: PageProps<"/order/[token]">) {
  return (
    <div className="shell flex max-w-[760px] flex-col gap-8 py-10 md:py-[72px]">
      <Suspense
        fallback={
          <p role="status" className="text-sm font-light text-muted">
            Loading your order
          </p>
        }
      >
        <Confirmation params={params} />
      </Suspense>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-medium uppercase tracking-[0.24em] text-muted">{label}</dt>
      <dd className="text-[15px] break-words">{children}</dd>
    </div>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-[15px]">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

/** Read now, never cached: it shows one Customer's contact details. */
async function Confirmation({ params }: { params: PageProps<"/order/[token]">["params"] }) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order) notFound();
  const delivery = order.fulfilment === "delivery";

  return (
    <>
      <OrderPlaced checkoutId={order.checkoutId} />
      <header className="flex flex-col gap-4">
        <Eyebrow line>Order {order.number}</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal">
          Order <em className="text-rose">confirmed</em>
        </h1>
        <p className="text-lg font-light text-muted">
          No emails are sent, so keep this page’s address to see your order again. It is deleted after 30 days.
        </p>
      </header>

      <dl className="grid gap-6 border-y border-line py-6 sm:grid-cols-2">
        <Fact label="Fulfilment">{delivery ? "Delivery" : "Collection"}</Fact>
        <Fact label="Date">
          {formatDate(order.date)}, {formatWindow(order.windowStart)}
        </Fact>
        <Fact label="Contact">
          {order.customerName}
          <br />
          {order.email}
          <br />
          {order.phone}
        </Fact>
        {delivery && <Fact label="Delivery address">{order.address}</Fact>}
      </dl>

      <ul aria-label="Order lines" className="flex flex-col">
        {order.lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-4 border-b border-line py-4 first:pt-0">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="font-serif text-[22px] leading-[1.05] font-normal">
                {line.qty} × {line.productName}
              </h2>
              <p className="text-[13px] font-light break-words text-muted">
                {[line.sizeLabel, ...line.options.map((o) => o.option), line.message && `“${line.message}”`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <span className="text-[15px] font-medium">{formatPrice(line.unitPriceCents * line.qty)}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2.5 rounded-[28px] bg-pink p-7 text-ink">
        <Total label="Subtotal" value={formatPrice(order.subtotalCents)} />
        <Total
          label={delivery ? "Delivery" : "Collection"}
          value={delivery ? formatPrice(order.deliveryFeeCents) : "Complimentary"}
        />
        <div className="flex items-baseline justify-between border-t border-ink/25 pt-2.5">
          <span className="text-xs font-medium uppercase tracking-[0.2em]">Total paid</span>
          <span className="font-serif text-[38px] leading-none">{formatPrice(order.totalCents)}</span>
        </div>
      </div>

      <div>
        <TextLink href="/#shop" className="inline-flex h-11 items-center">
          Back to the shop
        </TextLink>
      </div>
    </>
  );
}
