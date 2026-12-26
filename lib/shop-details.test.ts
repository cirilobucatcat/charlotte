import { describe, expect, it } from "vitest";
import { availableDates } from "./schedule";
import { LEAD_TIME, OPENING_HOURS } from "./shop-details";

describe("shop details", () => {
  it("states the hours of the Time windows and the lead time of the date rules", () => {
    expect(OPENING_HOURS).toBe("Tuesday to Sunday, 10:00 to 18:00");
    expect(LEAD_TIME).toBe("2 days");
  });

  it("names as open the days the date rules offer", () => {
    const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });
    const offered = new Set(availableDates("2026-12-26").map((date) => weekday.format(new Date(`${date}T00:00:00Z`))));
    const [first, last] = OPENING_HOURS.split(",")[0].split(" to ");
    expect(offered.size).toBe(6);
    expect([first, last]).toEqual(["Tuesday", "Sunday"]);
    expect(offered).toContain(first);
    expect(offered).toContain(last);
  });
});
