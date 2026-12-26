import type { Metadata } from "next";
import { CarePage } from "@/components/CarePage";
import { LEAD_TIME, OPENING_HOURS } from "@/lib/shop-details";

export const metadata: Metadata = { title: "FAQ" };

export default function FaqPage() {
  return (
    <CarePage
      title={
        <>
          Common <em className="text-rose">questions</em>
        </>
      }
      lead="A few things worth knowing before you wander through."
      sections={[
        {
          heading: "Can I really order a cake?",
          body: "No. Charlotte is a concept shop. No real orders or payments, and nothing is baked.",
        },
        {
          heading: "Can I try the checkout?",
          body: "Yes. It runs on test payments only. Use the test card shown on the checkout page, never a real one.",
        },
        {
          heading: "What happens to the details I type?",
          body: "Please make them up. An order keeps the details you enter and is deleted after 30 days. Card details go straight to Stripe, which handles the test payment.",
        },
        { heading: "How far ahead should I choose?", body: `At least ${LEAD_TIME}. ${OPENING_HOURS}.` },
        {
          heading: "Will I get an email?",
          body: "No. Your confirmation is the page you see after paying, so keep its address if you would like to return to it.",
        },
      ]}
    />
  );
}
