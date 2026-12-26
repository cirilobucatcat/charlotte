import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckoutView } from "@/components/CheckoutView";
import { TextLink } from "@/components/TextLink";
import { toBagProduct } from "@/lib/catalogue";
import { getCatalogue } from "@/lib/catalogue-data";
import { stripeKeys } from "@/lib/stripe-keys";

export const metadata: Metadata = {
  title: "Checkout",
};

export default function CheckoutPage() {
  return (
    <div className="shell flex flex-col gap-8 py-8 md:py-[72px]">
      <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
        Complete your <em className="text-rose">order</em>
      </h1>
      <Suspense
        fallback={
          <p role="status" className="text-sm font-light text-muted">
            Loading checkout
          </p>
        }
      >
        <Checkout />
      </Suspense>
    </div>
  );
}

/** Whether checkout can run is decided by the keys the server has now, not the ones it was built with. */
async function Checkout() {
  await connection();
  const keys = stripeKeys();

  if (!keys.ok) {
    return (
      <div className="flex max-w-[640px] flex-col items-start gap-4 border-t border-line pt-6">
        <h2 className="font-serif text-[28px] font-normal">Checkout is unavailable</h2>
        <p className="text-base leading-[1.7] font-light text-muted">
          {keys.reason === "missing"
            ? "Payment has not been set up on this copy of the shop, so nothing can be paid for. Your bag is kept."
            : "This shop only takes test payments, and it has not been given test keys. Nothing can be paid for. Your bag is kept."}
        </p>
        <TextLink href="/bag" className="inline-flex h-11 items-center">
          Back to your bag
        </TextLink>
      </div>
    );
  }

  const { products } = await getCatalogue();
  return <CheckoutView publishableKey={keys.publishableKey} catalogue={products.map(toBagProduct)} />;
}
