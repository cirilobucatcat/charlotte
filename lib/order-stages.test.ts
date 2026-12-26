import { describe, expect, it } from "vitest";
import { ORDER_STAGES, canCancel, canMove, nextStage, type OrderStage } from "./order-stages";

/** Every move the spec allows, written out. Anything not listed is refused. */
const allowed: Record<OrderStage, OrderStage[]> = {
  new: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

describe("Order stages", () => {
  it.each(ORDER_STAGES.flatMap((from) => ORDER_STAGES.map((to) => [from, to] as const)))("%s → %s", (from, to) => {
    expect(canMove(from, to)).toBe(allowed[from].includes(to));
  });

  it("has one step forward until Completed, and none after it or after Cancelled", () => {
    expect(ORDER_STAGES.map(nextStage)).toEqual(["preparing", "ready", "completed", null, null]);
  });

  it("offers Cancel only before Completed", () => {
    expect(ORDER_STAGES.filter(canCancel)).toEqual(["new", "preparing", "ready"]);
  });
});
