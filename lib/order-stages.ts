/*
 * How far along an Order is, and which Order stage can follow which. Pure, so the admin's buttons
 * and the server's check (against the stage saved in the database) use the same rule.
 */
export const ORDER_STAGES = ["new", "preparing", "ready", "completed", "cancelled"] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

export const STAGE_LABELS: Record<OrderStage, string> = {
  new: "New",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const isOrderStage = (value: unknown): value is OrderStage => (ORDER_STAGES as readonly unknown[]).includes(value);

const NEXT: Record<OrderStage, OrderStage | null> = {
  new: "preparing",
  preparing: "ready",
  ready: "completed",
  completed: null,
  cancelled: null,
};

/** The one step forward from a stage, or null at the end. */
export const nextStage = (stage: OrderStage) => NEXT[stage];

/** Any stage before Completed can be Cancelled. */
export const canCancel = (stage: OrderStage) => NEXT[stage] !== null;

export const canMove = (from: OrderStage, to: OrderStage) =>
  to === "cancelled" ? canCancel(from) : NEXT[from] === to;
