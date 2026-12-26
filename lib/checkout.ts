/*
 * Checkout's pure rules: what the page may send, what is missing from it, and what the Order costs.
 * The page uses them to show errors and totals; the server runs them again and believes only its
 * own catalogue. A browser never supplies an amount: `seenUnitPriceCents` exists so that a changed
 * price stops the payment, and is never added into anything.
 */
import { parseSignInEmail } from "./admin-email";
import { MAX_QTY, MIN_QTY, resolveBag, type BagCatalogue, type BagLine, type Fulfilment, type NewBagLine } from "./bag";
import { formatPrice } from "./format";
import { dateProblem, isTimeWindow, type TimeWindow } from "./schedule";
import { isUuid } from "./uuid";

export type CheckoutDetails = {
  name: string;
  email: string;
  phone: string;
  fulfilment: Fulfilment;
  /** Used for Delivery only. */
  address: string;
  date: string;
  window: TimeWindow | null;
};

export type CheckoutLine = NewBagLine & { seenUnitPriceCents: number };

export type CheckoutRequest = {
  details: CheckoutDetails;
  lines: CheckoutLine[];
  /** The checkout this page last tried to pay, so that a payment already made is never made twice. */
  previousCheckoutId: string | null;
};

/** An Order line as it will be kept: its own copy of names and prices. */
export type OrderLine = {
  slug: string;
  productName: string;
  sizeLabel: string;
  sizeDetail: string;
  options: { group: string; option: string }[];
  message: string;
  qty: number;
  unitPriceCents: number;
};

export type Priced =
  | { ok: true; lines: OrderLine[]; subtotalCents: number; feeCents: number; totalCents: number }
  | { ok: false; changes: string[] };

export function priceCheckout(sent: CheckoutLine[], catalogue: BagCatalogue, fulfilment: Fulfilment): Priced {
  const bag = resolveBag(
    sent.map((line, index): BagLine => ({ ...line, id: String(index) })),
    catalogue,
    fulfilment,
  );
  const changes: string[] = [];
  const lines: OrderLine[] = [];
  bag.lines.forEach((resolved, index) => {
    const asked = sent[index];
    if (resolved.status !== "available") {
      changes.push(`${asked.name} is no longer available.`);
      return;
    }
    const { product, size, optionNames, unitPriceCents } = resolved;
    if (unitPriceCents !== asked.seenUnitPriceCents) {
      changes.push(
        `${product.name} (${size.label}) is now ${formatPrice(unitPriceCents)}, not ${formatPrice(asked.seenUnitPriceCents)}.`,
      );
      return;
    }
    // A Message the Product no longer takes is neither charged for nor silently left off.
    if (asked.message.trim() && !product.allowsMessage) {
      changes.push(`${product.name} no longer takes a Message. Remove it from your bag and add it again without one.`);
      return;
    }
    lines.push({
      slug: product.slug,
      productName: product.name,
      sizeLabel: size.label,
      sizeDetail: size.detail,
      options: product.choiceGroups.map((group, i) => ({ group: group.name, option: optionNames[i] })),
      message: asked.message.trim(),
      qty: asked.qty,
      unitPriceCents,
    });
  });
  if (changes.length > 0) return { ok: false, changes };
  return { ok: true, lines, subtotalCents: bag.subtotalCents, feeCents: bag.feeCents, totalCents: bag.totalCents };
}

/** Made-up details for the "Fill with sample details" button. The date and Time window stay the Customer's. */
export const SAMPLE_DETAILS = {
  name: "Sample Customer",
  email: "sample@example.com",
  phone: "0900 000 0000",
  address: "1 Example Street, Sample Town",
};

export type DetailsErrors = Partial<Record<"name" | "email" | "phone" | "address" | "date" | "window", string>>;

export function detailsErrors(details: CheckoutDetails, today: string): DetailsErrors {
  const errors: DetailsErrors = {};
  if (!details.name.trim()) errors.name = "Enter a name.";
  if (!parseSignInEmail(details.email).ok) errors.email = "Enter a valid email address.";
  if (!/^\+?[\d\s()-]{6,}$/.test(details.phone.trim())) errors.phone = "Enter a phone number.";
  if (details.fulfilment === "delivery" && !details.address.trim()) errors.address = "Enter the delivery address.";
  const date = dateProblem(details.date, today);
  if (date) errors.date = date;
  if (!isTimeWindow(details.window)) errors.window = "Choose a time.";
  return errors;
}

/** The shop charges in US dollars, and Stripe takes no charge smaller than this. */
export const CURRENCY = "usd";
export const MIN_CHARGE_CENTS = 50;

export const MAX_LINES = 30;
export const MAX_MESSAGE = 30;
export const MAX_NAME = 100;
export const MAX_EMAIL = 200;
export const MAX_PHONE = 30;
export const MAX_ADDRESS = 500;

export function isCheckoutId(value: unknown): value is string {
  return typeof value === "string" && isUuid(value);
}

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

function parseLine(value: unknown): CheckoutLine | null {
  if (!isObject(value) || !isObject(value.options)) return null;
  const { slug, name, sizeId, options, message, qty, seenUnitPriceCents } = value;
  const chosen = Object.entries(options as Fields);
  if (
    !isText(slug, 200) ||
    !isText(name, 200) ||
    !isText(sizeId, 100) ||
    !isText(message, MAX_MESSAGE) ||
    !isWhole(qty, MIN_QTY, MAX_QTY) ||
    !isWhole(seenUnitPriceCents, 0, 100_000_000) ||
    chosen.length > 20 ||
    !chosen.every(([key, option]) => key.length <= 100 && isText(option, 100))
  ) {
    return null;
  }
  return {
    slug,
    name,
    sizeId,
    options: Object.fromEntries(chosen) as Record<string, string>,
    message,
    qty,
    seenUnitPriceCents,
  };
}

/** Server action arguments are whatever a client chose to send: rebuild them field by field. */
export function parseCheckoutRequest(value: unknown): CheckoutRequest | null {
  if (!isObject(value) || !isObject(value.details) || !Array.isArray(value.lines)) return null;
  const { name, email, phone, fulfilment, address, date, window } = value.details;
  const previous = value.previousCheckoutId;
  if (
    !isText(name, MAX_NAME) ||
    !isText(email, MAX_EMAIL) ||
    !isText(phone, MAX_PHONE) ||
    (fulfilment !== "collection" && fulfilment !== "delivery") ||
    !isText(address, MAX_ADDRESS) ||
    !isText(date, 10) ||
    !(window === null || isTimeWindow(window)) ||
    value.lines.length < 1 ||
    value.lines.length > MAX_LINES ||
    !(previous === null || isCheckoutId(previous))
  ) {
    return null;
  }
  const lines = value.lines.map(parseLine);
  if (lines.some((line) => !line)) return null;
  return {
    details: { name, email, phone, fulfilment, address, date, window },
    lines: lines as CheckoutLine[],
    previousCheckoutId: previous,
  };
}
