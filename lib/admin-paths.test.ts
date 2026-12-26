import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, currentSection } from "./admin-paths";

describe("currentSection", () => {
  it("marks Products on the list, a Product's edit page and the new Product page", () => {
    expect(currentSection("/admin/inventory")).toBe("Products");
    expect(currentSection("/admin/inventory/new")).toBe("Products");
    expect(currentSection("/admin/inventory/3f1c")).toBe("Products");
  });
  it("marks Categories on its own screen, not Products", () => {
    expect(currentSection("/admin/inventory/categories")).toBe("Categories");
  });
  it("marks the Overview on /admin only, not on everything under it", () => {
    expect(currentSection("/admin")).toBe("Overview");
    expect(currentSection("/admin/orders")).toBe("Orders");
  });
  it("lists the sections in navigation order", () => {
    expect(ADMIN_SECTIONS.map((s) => s.label)).toEqual(["Overview", "Orders", "Products", "Categories"]);
  });
  it("marks nothing elsewhere", () => {
    expect(currentSection("/admin/sign-in")).toBeNull();
    expect(currentSection("/admin/inventory-old")).toBeNull();
  });
});
