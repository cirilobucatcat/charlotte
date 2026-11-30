import { describe, expect, it } from "vitest";
import { parseSignInEmail } from "./admin-email";

describe("parseSignInEmail", () => {
  it("accepts an address and returns it trimmed and lower-cased, so it matches the admins table", () => {
    expect(parseSignInEmail("  Admin@Example.TEST ")).toEqual({ ok: true, email: "admin@example.test" });
  });

  it("asks for an address when the field is empty or only spaces", () => {
    expect(parseSignInEmail("")).toEqual({ ok: false, error: "Enter your email address." });
    expect(parseSignInEmail("   ")).toEqual({ ok: false, error: "Enter your email address." });
  });

  it("asks for an address when nothing was submitted", () => {
    expect(parseSignInEmail(null)).toEqual({ ok: false, error: "Enter your email address." });
  });

  it.each(["not-an-email", "missing-domain@", "@missing-local.test", "two@@example.test", "no tld@example", "a b@example.test"])(
    "rejects %j as not a valid address",
    (value) => {
      expect(parseSignInEmail(value)).toEqual({ ok: false, error: "Enter a valid email address." });
    },
  );

  it("rejects a value that is not text, such as an uploaded file", () => {
    expect(parseSignInEmail(new File([], "x.txt"))).toEqual({ ok: false, error: "Enter your email address." });
  });
});
