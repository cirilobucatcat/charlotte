/** The routes of Charlotte's admin, in one place. No `server-only`, so proxy.ts can import it too. */
/** The Overview, Charlotte's admin's first screen. */
export const OVERVIEW_PATH = "/admin";
export const ORDERS_PATH = "/admin/orders";
export const SIGN_IN_PATH = "/admin/sign-in";
export const CONFIRM_PATH = "/admin/confirm";
export const INVENTORY_PATH = "/admin/inventory";
export const CATEGORIES_PATH = `${INVENTORY_PATH}/categories`;

/** The sections of Charlotte's admin, in navigation order. Add one here when its pages exist. */
export const ADMIN_SECTIONS = [
  { href: OVERVIEW_PATH, label: "Overview" },
  { href: ORDERS_PATH, label: "Orders" },
  { href: INVENTORY_PATH, label: "Products" },
  { href: CATEGORIES_PATH, label: "Categories" },
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number]["label"];

/**
 * The section a pathname belongs to: the one with the longest address it sits under, so Categories
 * (under the Products list's address) wins over Products. The Overview's address holds every other
 * one, so only that address itself is the Overview. Null outside every section.
 */
export function currentSection(pathname: string): AdminSection | null {
  const matches = ADMIN_SECTIONS.filter(
    ({ href }) => pathname === href || (href !== OVERVIEW_PATH && pathname.startsWith(`${href}/`)),
  );
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.label ?? null;
}
