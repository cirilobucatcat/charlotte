/*
 * Product slugs: the last part of a Product's address, made from its name once and never changed
 * afterwards (ADR-0002). Pure functions, so the rules are covered by unit tests.
 */

export const MAX_SLUG_LENGTH = 60;

/** Letters that do not split into a base letter and an accent, folded by hand. */
const FOLDED: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", þ: "th", ł: "l" };

const clip = (slug: string, length: number) => slug.slice(0, length).replace(/-+$/, "");

/** Lower case with accents folded away: "Gâteaux" becomes "gateaux". Search matches on this too. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[ßæœøđðþł]/g, (letter) => FOLDED[letter]);
}

/**
 * "Petits gâteaux" becomes "petits-gateaux": lower-case ASCII letters and digits joined by single
 * hyphens, accents folded. A name with no letter or digit left (only symbols, or another script)
 * becomes "product".
 */
export function slugify(name: string): string {
  const slug = fold(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clip(slug, MAX_SLUG_LENGTH) || "product";
}

/** The slug for `name` that no one in `taken` has: "-2", "-3" and so on are added until it is free. */
export function uniqueSlug(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = slugify(name);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = clip(base, MAX_SLUG_LENGTH - suffix.length) + suffix;
    if (!used.has(candidate)) return candidate;
  }
}
