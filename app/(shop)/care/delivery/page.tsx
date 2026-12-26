import type { Metadata } from "next";
import { CarePage } from "@/components/CarePage";
import { formatWindow, TIME_WINDOWS } from "@/lib/schedule";
import { BOOKING_LIMIT, DELIVERY_FEE, LEAD_TIME, OPENING_HOURS } from "@/lib/shop-details";

export const metadata: Metadata = { title: "Delivery and collection" };

export default function DeliveryPage() {
  return (
    <CarePage
      title={
        <>
          Delivery and <em className="text-rose">collection</em>
        </>
      }
      lead="How an order would reach you. Charlotte is a concept shop, so nothing is baked, sent or waiting."
      sections={[
        {
          heading: "When",
          body: `${OPENING_HOURS}. We are closed on Mondays. Choose a date at least ${LEAD_TIME} ahead, and up to ${BOOKING_LIMIT}.`,
        },
        {
          heading: "Time windows",
          body: `Each order has one date and one two-hour window: ${TIME_WINDOWS.map(formatWindow).join(", ")}.`,
        },
        { heading: "Collection", body: "Collection is complimentary. Our counter is imaginary, so please do not set out for it." },
        {
          heading: "Delivery",
          body: `Delivery is ${DELIVERY_FEE} an order. Checkout asks for an address so you can see how it works; please make one up. Nothing is ever delivered.`,
        },
      ]}
    />
  );
}
