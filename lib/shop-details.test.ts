import { describe, expect, it } from "vitest";
import { LEAD_TIME, OPENING_HOURS } from "./shop-details";

describe("shop details", () => {
  it("states the hours of the Time windows and the lead time of the date rules", () => {
    expect(OPENING_HOURS).toBe("Tuesday to Sunday, 10:00 to 18:00");
    expect(LEAD_TIME).toBe("2 days");
  });
});
