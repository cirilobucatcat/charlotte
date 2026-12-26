/** The routes of Charlotte's admin, in one place. No `server-only`, so proxy.ts can import it too. */
export const SIGN_IN_PATH = "/admin/sign-in";
export const CONFIRM_PATH = "/admin/confirm";
export const INVENTORY_PATH = "/admin/inventory";
export const CATEGORIES_PATH = `${INVENTORY_PATH}/categories`;

/** The sections of Charlotte's admin, in navigation order. Add one here when its pages exist. */
export const ADMIN_SECTIONS = [
  { href: INVENTORY_PATH, label: "Products" },
  { href: CATEGORIES_PATH, label: "Categories" },
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number]["label"];

/**
 * The section a pathname belongs to: the one with the longest address it sits under, so Categories
 * (under the Products list's address) wins over Products. Null outside every section.
 */
export function currentSection(pathname: string): AdminSection | null {
  const matches = ADMIN_SECTIONS.filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.label ?? null;
}
