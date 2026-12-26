"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Appearance, Stripe } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { confirmCheckoutAction, startCheckoutAction } from "@/app/(shop)/checkout/actions";
import { resolveBag, type BagCatalogue, type Fulfilment, type PricedBag } from "@/lib/bag";
import { useCart } from "@/lib/cart";
import {
  detailsErrors,
  MAX_ADDRESS,
  MAX_EMAIL,
  MAX_NAME,
  MAX_PHONE,
  SAMPLE_DETAILS,
  type CheckoutDetails,
  type DetailsErrors,
} from "@/lib/checkout";
import { formatPrice } from "@/lib/format";
import { readPendingCheckout, savePendingCheckout } from "@/lib/pending-checkout";
import { shopToday } from "@/lib/schedule";
import { Button, ButtonLink } from "./Button";
import { ErrorSummary } from "./ErrorSummary";
import { TextAreaField } from "./FormFields";
import { ScheduleFields } from "./ScheduleFields";
import { SegmentedControl } from "./SegmentedControl";
import { TextField } from "./TextField";

const CURRENCY = "usd";

const modes: { value: Fulfilment; label: string }[] = [
  { value: "collection", label: "Collection" },
  { value: "delivery", label: "Delivery" },
];

/** Stripe draws the card fields in its own frame, so it is handed the Charlotte tokens. */
function cardAppearance(): Appearance {
  const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
  return {
    theme: "stripe",
    variables: {
      colorPrimary: token("rose"),
      colorBackground: token("surface"),
      colorText: token("ink"),
      colorTextSecondary: token("muted"),
      colorDanger: token("rose"),
      fontFamily: "Jost, system-ui, sans-serif",
      borderRadius: "16px",
    },
    rules: { ".Input": { border: `1px solid ${token("line")}`, boxShadow: "none" } },
  };
}

const FONTS = [{ cssSrc: "https://fonts.googleapis.com/css2?family=Jost:wght@300;400;500&display=swap" }];

type Props = { publishableKey: string; catalogue: BagCatalogue };

export function CheckoutView({ publishableKey, catalogue: initialCatalogue }: Props) {
  const { items, mode, hydrated } = useCart();
  // Replaced by the server's answer when something changed under the Customer's feet.
  const [fresh, setFresh] = useState<BagCatalogue | null>(null);
  const catalogue = fresh ?? initialCatalogue;
  const bag = useMemo(() => resolveBag(items, catalogue, mode), [items, catalogue, mode]);

  // Pages stay mounted but hidden (<Activity>): come back to the page's own catalogue, not an old one.
  useLayoutEffect(() => () => setFresh(null), []);
  useShowPaidOrder(hydrated);

  if (!hydrated) {
    return (
      <p role="status" className="text-sm font-light text-muted">
        Loading your bag
      </p>
    );
  }
  return <Checkout publishableKey={publishableKey} bag={bag} onChanged={setFresh} />;
}

/**
 * Coming back to checkout after a payment whose confirmation never arrived: ask the server about it,
 * and show its Order. Only the device that paid holds the checkout's id. Whatever is in the Bag now
 * (its Products may since have sold out), and without waiting for Stripe's webhook.
 */
function useShowPaidOrder(hydrated: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!hydrated) return;
    const pending = readPendingCheckout();
    if (!pending) return;
    let current = true;
    confirmCheckoutAction(pending.checkoutId)
      .then((confirmed) => {
        if (current && confirmed.status === "paid") router.replace(`/order/${confirmed.token}`);
      })
      // Pressing Pay asks again, so there is nothing to say here.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [hydrated, router]);
}

function Checkout({
  publishableKey,
  bag,
  onChanged,
}: {
  publishableKey: string;
  bag: PricedBag;
  onChanged: (catalogue: BagCatalogue) => void;
}) {
  const [changes, setChanges] = useState<string[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  // Stripe.js is loaded from Stripe, and only on this page.
  const [stripe] = useState<Promise<Stripe | null>>(() =>
    loadStripe(publishableKey).catch(() => {
      setLoadFailed(true);
      return null;
    }),
  );
  const [appearance] = useState(cardAppearance);
  const available = bag.lines.filter((l) => l.status === "available");
  const unavailable = bag.lines.length - available.length;

  useLayoutEffect(() => () => setChanges([]), []);

  const notice = changes.length > 0 && (
    <div role="alert" className="flex flex-col gap-2 rounded-2xl border border-rose p-5 text-rose">
      <h2 className="font-serif text-[28px] leading-none font-normal">Something changed</h2>
      <ul className="flex flex-col gap-1 text-[15px]">
        {changes.map((change) => (
          <li key={change}>{change}</li>
        ))}
      </ul>
      <p className="text-[15px]">Nothing has been charged. Check your order before paying.</p>
    </div>
  );

  if (available.length === 0) {
    return (
      <div className="flex flex-col items-start gap-5">
        {notice}
        <p className="text-base font-light text-muted">There is nothing in your bag that can be paid for.</p>
        <ButtonLink href="/bag" variant="outline">
          View your bag
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {notice}
      {loadFailed && (
        <p role="alert" className="text-[15px] text-rose">
          The card fields could not load. Check your connection and reload the page.
        </p>
      )}
      <Elements
        stripe={stripe}
        options={{
          mode: "payment",
          currency: CURRENCY,
          amount: Math.max(50, bag.totalCents),
          allowedPaymentMethodTypes: ["card"],
          appearance,
          fonts: FONTS,
        }}
      >
        <CheckoutForm
          bag={bag}
          unavailable={unavailable}
          onChanged={(catalogue, found) => {
            setChanges(found);
            if (catalogue) onChanged(catalogue);
            window.scrollTo({ top: 0 });
          }}
          onAttempt={() => setChanges([])}
        />
      </Elements>
    </div>
  );
}

/** The fields that can be wrong, in the order they appear: `[id, label]`. */
const FIELDS: Record<keyof DetailsErrors, [string, string]> = {
  name: ["checkout-name", "Name"],
  email: ["checkout-email", "Email"],
  phone: ["checkout-phone", "Phone"],
  address: ["checkout-address", "Delivery address"],
  date: ["checkout-date", "Date"],
  window: ["checkout-window", "Time"],
};

const sectionHeading = "font-serif text-[28px] leading-none font-normal";

const UNCONFIRMED =
  "Your payment went through, but we could not confirm your order yet. Press Pay again; you will not be charged twice.";

function CheckoutForm({
  bag,
  unavailable,
  onChanged,
  onAttempt,
}: {
  bag: PricedBag;
  unavailable: number;
  onChanged: (catalogue: BagCatalogue | null, changes: string[]) => void;
  onAttempt: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const { mode, setMode, date, window: timeWindow } = useCart();
  const [contact, setContact] = useState({ name: "", email: "", phone: "", address: "" });
  const [errors, setErrors] = useState<DetailsErrors>({});
  // Back from a card check that needed a full redirect (/checkout/complete) and did not go through.
  const [problem, setProblem] = useState<string | null>(() =>
    window.location.search.includes("payment=failed")
      ? "The payment did not go through. Nothing was charged. You can try again, or use another card."
      : null,
  );
  const [busy, setBusy] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const delivery = mode === "delivery";

  useLayoutEffect(
    () => () => {
      setBusy(false);
      setProblem(null);
      setErrors({});
    },
    [],
  );

  function showErrors(next: DetailsErrors) {
    setErrors(next);
    // Once the summary is on screen, bring it into view for keyboard and screen reader users.
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  const summary = (Object.keys(FIELDS) as (keyof DetailsErrors)[]).flatMap((key) => {
    const message = errors[key];
    // The address is only asked for, and so only linked to, for Delivery.
    if (!message || (key === "address" && !delivery)) return [];
    const [id, label] = FIELDS[key];
    return [{ id, label, message }];
  });

  const field = (key: keyof typeof contact) => ({
    id: FIELDS[key][0],
    value: contact[key],
    onChange: (e: { target: { value: string } }) => setContact({ ...contact, [key]: e.target.value }),
    error: errors[key],
  });

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (busy || !stripe || !elements) return;
    const details: CheckoutDetails = { ...contact, fulfilment: mode, date, window: timeWindow };
    const found = detailsErrors(details, shopToday());
    setProblem(null);
    onAttempt();
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await attempt(stripe, elements, details);
    } catch {
      setProblem("We could not reach the shop. Check your connection and try again; you will not be charged twice.");
    }
    setBusy(false);
  }

  async function attempt(
    stripe: NonNullable<ReturnType<typeof useStripe>>,
    elements: NonNullable<ReturnType<typeof useElements>>,
    details: CheckoutDetails,
  ) {
    // Stripe checks its own fields first; what is wrong is shown inside them.
    const { error: fieldError } = await elements.submit();
    if (fieldError) return;

    const lines = bag.lines.flatMap((l) =>
      l.status === "available"
        ? [
            {
              slug: l.line.slug,
              name: l.line.name,
              sizeId: l.line.sizeId,
              options: l.line.options,
              message: l.line.message,
              qty: l.line.qty,
              seenUnitPriceCents: l.unitPriceCents,
            },
          ]
        : [],
    );
    const lineIds = bag.lines.filter((l) => l.status === "available").map((l) => l.line.id);
    const previous = readPendingCheckout();
    const started = await startCheckoutAction({ details, lines, previousCheckoutId: previous?.checkoutId ?? null });

    if (started.status === "invalid") return showErrors(started.errors);
    if (started.status === "changed") return onChanged(started.catalogue, started.changes);
    if (started.status === "unavailable") return setProblem("Checkout is unavailable just now. Nothing was charged.");
    if (started.status === "error") return setProblem("Something went wrong on our side. Nothing was charged. Try again.");
    // The last attempt had been paid after all: show that Order instead of charging again.
    if (started.status === "paid") return router.push(`/order/${started.token}`);

    savePendingCheckout({ checkoutId: started.checkoutId, lineIds });
    const { error } = await stripe.confirmPayment({
      elements,
      clientSecret: started.clientSecret,
      confirmParams: { return_url: `${window.location.origin}/checkout/complete?checkout=${started.checkoutId}` },
      redirect: "if_required",
    });
    if (error) {
      return setProblem(
        `${error.message ?? "The payment did not go through."} Nothing was charged. You can try again, or use another card.`,
      );
    }
    const confirmed = await confirmCheckoutAction(started.checkoutId);
    if (confirmed.status !== "paid") return setProblem(UNCONFIRMED);
    router.push(`/order/${confirmed.token}`);
  }

  return (
    <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] md:gap-x-16 lg:gap-x-24">
      <form noValidate onSubmit={pay} className="flex min-w-0 flex-col gap-10">
        <p className="rounded-2xl border border-line bg-surface p-5 text-[15px] leading-[1.7] font-light">
          This is a concept shop. Please do not enter real details, and never a real card.
        </p>
        <ErrorSummary ref={summaryRef} errors={summary} before="paying" />

        <fieldset className="flex min-w-0 flex-col gap-5">
          <legend className={sectionHeading}>Your details</legend>
          <div className="pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setContact(SAMPLE_DETAILS);
                setErrors({});
              }}
            >
              Fill with sample details
            </Button>
          </div>
          <TextField label="Name" autoComplete="off" maxLength={MAX_NAME} {...field("name")} />
          <TextField label="Email" type="email" autoComplete="off" maxLength={MAX_EMAIL} {...field("email")} />
          <TextField label="Phone" type="tel" autoComplete="off" maxLength={MAX_PHONE} {...field("phone")} />
        </fieldset>

        <fieldset className="flex min-w-0 flex-col gap-5">
          <legend className={sectionHeading}>Collection or delivery</legend>
          <div className="pt-4">
            <SegmentedControl label="Collection or delivery" options={modes} value={mode} onChange={setMode} />
          </div>
          {delivery && (
            <TextAreaField label="Delivery address" autoComplete="off" maxLength={MAX_ADDRESS} rows={3} {...field("address")} />
          )}
          <ScheduleFields
            dateError={errors.date}
            windowError={errors.window}
            dateId={FIELDS.date[0]}
            windowId={FIELDS.window[0]}
          />
        </fieldset>

        <fieldset className="flex min-w-0 flex-col gap-5">
          <legend className={sectionHeading}>Card</legend>
          <div className="flex flex-col gap-1 pt-4 text-[13px] leading-[1.7] font-light text-muted">
            <p>
              Test card that pays: <span className="font-normal whitespace-nowrap text-ink">4242 4242 4242 4242</span>
            </p>
            <p>
              Test card that is always declined:{" "}
              <span className="font-normal whitespace-nowrap text-ink">4000 0000 0000 0002</span>
            </p>
            <p>Use any future expiry date and any three-digit security code.</p>
          </div>
          <PaymentElement
            options={{ wallets: { applePay: "never", googlePay: "never", link: "never" } }}
            onLoadError={() => setProblem("The card fields could not load. Reload the page to try again.")}
          />
        </fieldset>

        {problem && (
          <p role="alert" className="text-[15px] text-rose">
            {problem}
          </p>
        )}
        <Button type="submit" disabled={busy || !stripe}>
          {busy ? "Paying" : `Pay ${formatPrice(bag.totalCents)}`}
        </Button>
      </form>

      <Summary bag={bag} delivery={delivery} unavailable={unavailable} />
    </div>
  );
}

function Summary({ bag, delivery, unavailable }: { bag: PricedBag; delivery: boolean; unavailable: number }) {
  return (
    <aside
      aria-label="Order summary"
      className="flex flex-col gap-2.5 rounded-[28px] bg-pink p-6 text-ink max-md:order-first md:sticky md:top-[calc(var(--header-h)+2rem)] md:p-8"
    >
      <ul className="flex flex-col gap-3 border-b border-ink/25 pb-3">
        {bag.lines.map((l) =>
          l.status === "available" ? (
            <li key={l.line.id} className="flex justify-between gap-4">
              <span className="flex min-w-0 flex-col">
                <span className="font-serif text-[22px] leading-[1.05]">
                  {l.line.qty} × {l.product.name}
                </span>
                <span className="text-[13px] font-light break-words">
                  {[l.size.label, ...l.optionNames, l.line.message && `“${l.line.message}”`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-[15px]">{formatPrice(l.totalCents)}</span>
            </li>
          ) : null,
        )}
      </ul>
      {unavailable > 0 && <p className="text-[13px]">Unavailable lines in your bag are not included.</p>}
      <div className="flex justify-between text-[15px]">
        <span>Subtotal</span>
        <span>{formatPrice(bag.subtotalCents)}</span>
      </div>
      <div className="flex justify-between text-[15px]">
        <span>{delivery ? "Delivery" : "Collection"}</span>
        <span>{delivery ? formatPrice(bag.feeCents) : "Complimentary"}</span>
      </div>
      <div className="flex items-baseline justify-between border-t border-ink/25 pt-2.5">
        <span className="text-xs font-medium uppercase tracking-[0.2em]">Total</span>
        <span className="font-serif text-[38px] leading-none">{formatPrice(bag.totalCents)}</span>
      </div>
    </aside>
  );
}
