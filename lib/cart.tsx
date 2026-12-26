"use client";

import { createContext, use, useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  addLine,
  clampQty,
  EMPTY_BAG,
  parseStoredBag,
  type BagState,
  type Fulfilment,
  type NewBagLine,
} from "./bag";
import type { TimeWindow } from "./schedule";

const STORAGE_KEY = "charlotte:cart:v2";
/** The Bag's old format: lines held a size label, a sponge name and a price. Cleared on load. */
const LEGACY_STORAGE_KEY = "charlotte:cart:v1";

/*
 * The Bag lives in a tiny external store backed by localStorage and read
 * through useSyncExternalStore. The server snapshot is always the empty Bag,
 * so hydration matches and the stored Bag appears right after.
 *
 * The store knows nothing about the catalogue: matching lines against current
 * Products, Sizes and Options is done where the data is (lib/bag.ts).
 */
let state: BagState = EMPTY_BAG;
let loaded = false;
const listeners = new Set<() => void>();

function getSnapshot() {
  if (!loaded) {
    loaded = true;
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      state = parseStoredBag(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      state = EMPTY_BAG;
    }
  }
  return state;
}

function getServerSnapshot() {
  return EMPTY_BAG;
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

function write(next: BagState) {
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
  setDate(date: string) {
    write({ ...getSnapshot(), date });
  },
  setWindow(timeWindow: TimeWindow | null) {
    write({ ...getSnapshot(), window: timeWindow });
  },
};

function subscribeNever() {
  return () => {};
}

type CartValue = BagState &
  typeof actions & {
    /** Everything stored, unavailable lines included. */
    count: number;
    /** False during the server render and hydration, before the stored Bag is read. */
    hydrated: boolean;
  };

const CartContext = createContext(false);

export function CartProvider({ children }: { children: ReactNode }) {
  return <CartContext value>{children}</CartContext>;
}

/**
 * The Bag, for one component. Each consumer reads the store itself rather than taking a value from
 * context: a part of the page that streams in late (a Suspense boundary) must hydrate against the
 * server's empty Bag, even though the rest of the page already shows the stored one.
 */
export function useCart(): CartValue {
  if (!use(CartContext)) throw new Error("useCart must be used inside <CartProvider>");
  const cart = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  return useMemo<CartValue>(() => {
    const count = cart.items.reduce((sum, i) => sum + i.qty, 0);
    return { ...cart, ...actions, count, hydrated };
  }, [cart, hydrated]);
}
