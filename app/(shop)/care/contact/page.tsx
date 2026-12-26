import type { Metadata } from "next";
import { CarePage } from "@/components/CarePage";
import { OPENING_HOURS, SHOP_ADDRESS, SHOP_EMAIL } from "@/lib/shop-details";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <CarePage
      title={
        <>
          Get in <em className="text-rose">touch</em>
        </>
      }
      lead="Charlotte lives only on this site, so there is nobody waiting to reply."
      sections={[
        { heading: "Visit", body: `${SHOP_ADDRESS}. A made-up address, open in spirit ${OPENING_HOURS}.` },
        { heading: "Write", body: `${SHOP_EMAIL} is an example address. Messages sent to it reach nobody.` },
        { heading: "Call", body: "There is no telephone." },
      ]}
    />
  );
}
