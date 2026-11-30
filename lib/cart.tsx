"use client";

import { createContext, use, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { addLine, clampQty, lineId, type BagLine, type Fulfilment, type NewBagLine } from "./bag";

type CartState = { items: BagLine[]; mode: Fulfilment };

const STORAGE_KEY = "charlotte:cart:v2";
/** The Bag's old format: lines held a size label, a sponge name and a price. Cleared on load. */
const LEGACY_STORAGE_KEY = "charlotte:cart:v1";
const EMPTY: CartState = { items: [], mode: "pickup" };

/*
 * The Bag lives in a tiny external store backed by localStorage and read
 * through useSyncExternalStore. The server snapshot is always the empty Bag,
 * so hydration matches and the stored Bag appears right after.
 *
 * The store knows nothing about the catalogue: matching lines against current
 * Products, Sizes and Options is done where the data is (lib/bag.ts).
 */
let state: CartState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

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
    typeof v.date !== "string" ||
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
    date: v.date,
    qty: clampQty(v.qty),
  };
  return { ...item, id: lineId(item) };
}

function parse(raw: string | null): CartState {
  if (!raw) return EMPTY;
  try {
    const data = JSON.parse(raw) as { items?: unknown; mode?: unknown };
    let items: BagLine[] = [];
    for (const stored of Array.isArray(data.items) ? data.items : []) {
      const line = toLine(stored);
      if (line) items = addLine(items, line); // lines that now share an id merge
    }
    return { items, mode: data.mode === "delivery" ? "delivery" : "pickup" };
  } catch {
    return EMPTY;
  }
}

function getSnapshot() {
  if (!loaded) {
    loaded = true;
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      state = parse(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      state = EMPTY;
    }
  }
  return state;
}

function getServerSnapshot() {
  return EMPTY;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  // Another tab changed the Bag (or cleared storage): re-read on next snapshot.
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  loaded = false;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function write(next: CartState) {
  state = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked; the Bag still works for this visit.
  }
  emit();
}

const actions = {
  add(item: NewBagLine) {
    const current = getSnapshot();
    write({ ...current, items: addLine(current.items, item) });
  },
  setQty(id: string, qty: number) {
    const current = getSnapshot();
    write({
      ...current,
      items: current.items.map((i) => (i.id === id ? { ...i, qty: clampQty(qty) } : i)),
    });
  },
  remove(id: string) {
    const current = getSnapshot();
    write({ ...current, items: current.items.filter((i) => i.id !== id) });
  },
  clear() {
    write({ ...getSnapshot(), items: [] });
  },
  setMode(mode: Fulfilment) {
    write({ ...getSnapshot(), mode });
  },
};

function subscribeNever() {
  return () => {};
}

type CartValue = CartState &
  typeof actions & {
    /** Everything stored, unavailable lines included. */
    count: number;
    /** False during the server render and hydration, before the stored Bag is read. */
    hydrated: boolean;
  };

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const cart = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  const value = useMemo<CartValue>(() => {
    const count = cart.items.reduce((sum, i) => sum + i.qty, 0);
    return { ...cart, ...actions, count, hydrated };
  }, [cart, hydrated]);

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart() {
  const cart = use(CartContext);
  if (!cart) throw new Error("useCart must be used inside <CartProvider>");
  return cart;
}
