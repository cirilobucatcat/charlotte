import { describe, expect, it } from "vitest";
import { formatDate, formatPrice, pluralize } from "./format";

describe("formatPrice", () => {
  it("shows whole dollars without decimals", () => {
    expect(formatPrice(4800)).toBe("$48");
    expect(formatPrice(0)).toBe("$0");
  });

  it("shows two decimals when there are cents", () => {
    expect(formatPrice(450)).toBe("$4.50");
    expect(formatPrice(4805)).toBe("$48.05");
    expect(formatPrice(99)).toBe("$0.99");
  });

  it("does not add thousands separators", () => {
    expect(formatPrice(125000)).toBe("$1250");
  });
});

describe("pluralize", () => {
  it("uses the singular for exactly one", () => {
    expect(pluralize(1, "item", "items")).toBe("1 item");
  });

  it("uses the plural for zero and for many", () => {
    expect(pluralize(0, "item", "items")).toBe("0 items");
    expect(pluralize(3, "item", "items")).toBe("3 items");
  });
});

describe("formatDate", () => {
  it("formats a yyyy-mm-dd value as a short weekday, day and month", () => {
    expect(formatDate("2027-06-15")).toMatch(/Tue.*15 Jun/);
  });

  it("returns the input unchanged when it is not a date", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("soon")).toBe("soon");
  });
});
