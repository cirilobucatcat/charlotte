/*
 * The Bag's logic, with no React and no storage: what a Bag line is, how lines
 * merge, and how stored lines are matched against current catalogue data. A line
 * stores no price; totals always come from the catalogue passed in.
 */

import { isTimeWindow, type TimeWindow } from "./schedule";

export const FULFILMENTS = ["collection", "delivery"] as const;
export type Fulfilment = (typeof FULFILMENTS)[number];
export const FULFILMENT_LABELS: Record<Fulfilment, string> = { collection: "Collection", delivery: "Delivery" };
export const FULFILMENT_OPTIONS = FULFILMENTS.map((value) => ({ value, label: FULFILMENT_LABELS[value] }));

export type BagLine = {
  id: string;
  slug: string;
  /** The name the line was added under. Display only: it lets an unavailable line say what it was. */
  name: string;
  sizeId: string;
  /** `{ choiceGroupId: optionId }` */
  options: Record<string, string>;
  message: string;
  qty: number;
};

export type NewBagLine = Omit<BagLine, "id">;

export const DELIVERY_FEE_CENTS = 800; // sample price
export const MIN_QTY = 1;
export const MAX_QTY = 9;

export function clampQty(qty: number) {
  return Math.min(MAX_QTY, Math.max(MIN_QTY, Math.round(qty)));
}

/** Lines with the same Product, Size, Options and Message are the same line. */
export function lineId(item: NewBagLine) {
  const options = Object.entries(item.options)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([group, option]) => `${group}=${option}`)
    .join(",");
  return [item.slug, item.sizeId, options, item.message.trim()].join("|");
}

/** Add an item to a list of lines: merge into the matching line, or append a new one. */
export function addLine(items: BagLine[], item: NewBagLine): BagLine[] {
  const id = lineId(item);
  const existing = items.find((i) => i.id === id);
  return existing
    ? items.map((i) => (i.id === id ? { ...i, qty: clampQty(i.qty + item.qty) } : i))
    : [...items, { ...item, message: item.message.trim(), id, qty: clampQty(item.qty) }];
}

/**
 * Join stored lines that are now the same line, keeping every item: what will not fit in one line of
 * `MAX_QTY` goes into further lines after it, each with an id of its own. (A newline is in no
 * Message, so no other line can have that id.)
 */
function mergeStored(stored: BagLine[]): BagLine[] {
  const merged = new Map<string, BagLine>();
  for (const line of stored) {
    const qty = (merged.get(line.id)?.qty ?? 0) + line.qty;
    merged.set(line.id, { ...(merged.get(line.id) ?? line), qty });
  }
  return [...merged.values()].flatMap((line) =>
    Array.from({ length: Math.ceil(line.qty / MAX_QTY) }, (_, i) => ({
      ...line,
      id: i === 0 ? line.id : `${line.id}\n${i + 1}`,
      qty: Math.min(MAX_QTY, line.qty - i * MAX_QTY),
    })),
  );
}

/** Everything the Bag keeps on the device. The date and Time window are for the whole Order. */
export type BagState = {
  items: BagLine[];
  mode: Fulfilment;
  /** "yyyy-mm-dd", or "" until one is chosen. It may have passed since: check it before use. */
  date: string;
  window: TimeWindow | null;
};

export const EMPTY_BAG: BagState = { items: [], mode: "collection", date: "", window: null };

function isOptions(value: unknown): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === "string")
  );
}

/** Rebuild a stored line, recomputing its id. Returns null for anything malformed. */
function toLine(value: unknown): BagLine | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.slug !== "string" ||
    typeof v.name !== "string" ||
    typeof v.sizeId !== "string" ||
    !isOptions(v.options) ||
    typeof v.message !== "string" ||
    typeof v.qty !== "number" ||
    !Number.isFinite(v.qty)
  ) {
    return null;
  }
  const item: NewBagLine = {
    slug: v.slug,
    name: v.name,
    sizeId: v.sizeId,
    options: v.options,
    message: v.message.trim(),
    qty: clampQty(v.qty),
  };
  return { ...item, id: lineId(item) };
}

/**
 * Read a saved Bag, whatever shape it was saved in: lines used to carry their own date (now
 * ignored), and Collection used to be called "pickup".
 */
export function parseStoredBag(raw: string | null): BagState {
  if (!raw) return EMPTY_BAG;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const stored: unknown[] = Array.isArray(data.items) ? data.items : [];
    return {
      items: mergeStored(stored.map(toLine).filter((line) => line !== null)),
      mode: data.mode === "delivery" ? "delivery" : "collection",
      date: typeof data.date === "string" ? data.date : "",
      window: isTimeWindow(data.window) ? data.window : null,
    };
  } catch {
    return EMPTY_BAG;
  }
}

/** What the Bag page needs to know about one visible Product. */
export type BagProduct = {
  slug: string;
  name: string;
  soldOut: boolean;
  allowsMessage: boolean;
  sizes: { id: string; label: string; detail: string; priceCents: number }[];
  choiceGroups: { id: string; name: string; options: { id: string; name: string }[] }[];
};

/** Visible Products only. A Product that is not in here is Hidden, in a hidden Category, or gone. */
export type BagCatalogue = BagProduct[];

export type ResolvedLine =
  | {
      status: "available";
      line: BagLine;
      product: BagProduct;
      size: BagProduct["sizes"][number];
      /** One name per Choice group, in the Product's group order. */
      optionNames: string[];
      unitPriceCents: number;
      totalCents: number;
    }
  | { status: "unavailable"; line: BagLine };

export type PricedBag = {
  lines: ResolvedLine[];
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
};

function resolveLine(line: BagLine, catalogue: BagCatalogue): ResolvedLine {
  const unavailable: ResolvedLine = { status: "unavailable", line };

  const product = catalogue.find((p) => p.slug === line.slug);
  if (!product || product.soldOut) return unavailable;

  const size = product.sizes.find((s) => s.id === line.sizeId);
  if (!size) return unavailable;

  // The line must have exactly one Option for each of the Product's Choice groups.
  const chosen = Object.keys(line.options);
  if (chosen.length !== product.choiceGroups.length) return unavailable;
  const optionNames: string[] = [];
  for (const group of product.choiceGroups) {
    const option = group.options.find((o) => o.id === line.options[group.id]);
    if (!option) return unavailable;
    optionNames.push(option.name);
  }

  const unitPriceCents = size.priceCents;
  return { status: "available", line, product, size, optionNames, unitPriceCents, totalCents: unitPriceCents * line.qty };
}

/** Match stored lines against current catalogue data and price the ones that can still be bought. */
export function resolveBag(lines: BagLine[], catalogue: BagCatalogue, mode: Fulfilment): PricedBag {
  const resolved = lines.map((line) => resolveLine(line, catalogue));
  const subtotalCents = resolved.reduce((sum, l) => sum + (l.status === "available" ? l.totalCents : 0), 0);
  const feeCents = mode === "delivery" && subtotalCents > 0 ? DELIVERY_FEE_CENTS : 0;
  return { lines: resolved, subtotalCents, feeCents, totalCents: subtotalCents + feeCents };
}
