import { describe, expect, it } from "vitest";
import { availableDates, dateProblem, formatWindow, isTimeWindow, shopToday, TIME_WINDOWS } from "./schedule";

// Saturday 26 December 2026.
const TODAY = "2026-12-26";

describe("shopToday", () => {
  it("is the date in the shop's time zone (Asia/Manila), not UTC's", () => {
    expect(shopToday(new Date("2026-12-25T15:59:00Z"))).toBe("2026-12-25");
    expect(shopToday(new Date("2026-12-25T16:00:00Z"))).toBe("2026-12-26");
  });
});

describe("dateProblem", () => {
  it("accepts two days ahead and refuses tomorrow and today", () => {
    expect(dateProblem("2026-12-29", TODAY)).toBeNull(); // Tuesday, 3 days ahead
    expect(dateProblem("2026-12-27", TODAY)).toMatch(/2 days/);
    expect(dateProblem("2026-12-26", TODAY)).toMatch(/2 days/);
    // Wednesday 2 Dec, asked on Monday 30 Nov: exactly two days ahead.
    expect(dateProblem("2026-12-02", "2026-11-30")).toBeNull();
  });

  it("refuses Mondays", () => {
    expect(dateProblem("2026-12-28", TODAY)).toMatch(/Monday/);
  });

  it("accepts 60 days ahead and refuses 61", () => {
    expect(dateProblem("2027-02-24", TODAY)).toBeNull();
    expect(dateProblem("2027-02-25", TODAY)).toMatch(/60 days/);
  });

  it("asks for a date when there is none, or it is not a date", () => {
    expect(dateProblem("", TODAY)).toMatch(/Choose a date/);
    expect(dateProblem("2027-02-30", TODAY)).toMatch(/Choose a date/);
    expect(dateProblem("soon", TODAY)).toMatch(/Choose a date/);
  });
});

describe("availableDates", () => {
  it("lists every open day from 2 to 60 days ahead, without Mondays or tomorrow", () => {
    const dates = availableDates(TODAY);
    expect(dates.slice(0, 3)).toEqual(["2026-12-29", "2026-12-30", "2026-12-31"]); // 28th is a Monday
    expect(dates.at(-1)).toBe("2027-02-24");
    expect(dates).not.toContain("2027-01-04");
    expect(dates).toHaveLength(50); // 59 days, nine of them Mondays
  });
});

describe("Time windows", () => {
  it("are two hours each from 10:00 to 18:00", () => {
    expect(TIME_WINDOWS.map(formatWindow)).toEqual(["10:00 – 12:00", "12:00 – 14:00", "14:00 – 16:00", "16:00 – 18:00"]);
    expect(isTimeWindow(12)).toBe(true);
    expect(isTimeWindow(18)).toBe(false);
    expect(isTimeWindow(11)).toBe(false);
  });
});
