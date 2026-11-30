/*
 * Artwork lives in code, keyed by slug, until photos replace it: the flat
 * illustration, the hero cake palette, the bag thumbnail and the badge tone.
 * A Product without an entry here (one an Admin adds later) gets `fallback`.
 */

export type IllustrationVariant = "layer" | "drip" | "petits";

/** Palette for the pedestal cake used in the hero and on product pages. */
export type HeroColors = {
  light: string;
  base: string;
  shade: string;
  top: string;
  berry: string;
};

export type Artwork = {
  illustration: { variant: IllustrationVariant; colors: Record<string, string> };
  hero?: HeroColors;
  /** Mini cake in the bag. */
  thumb: { body: string; top: string; accent: string };
  badgeTone: "light" | "dark";
};

const artwork: Record<string, Artwork> = {
  "strawberry-charlotte": {
    illustration: {
      variant: "layer",
      colors: { base: "#F4B6DF", top: "#FCE3F3", shade: "#DC8FC2", berry: "#C8325A" },
    },
    hero: { light: "#FCE3F3", base: "#F4B6DF", shade: "#DC8FC2", top: "#FCE3F3", berry: "#C8325A" },
    thumb: { body: "#F4B6DF", top: "#FCE3F3", accent: "#C8325A" },
    badgeTone: "light",
  },
  "midnight-chocolate": {
    illustration: {
      variant: "drip",
      colors: { base: "#5A3426", top: "#3A1F16", drip: "#3A1F16", cherry: "#9E1F45" },
    },
    hero: { light: "#7A4A38", base: "#5A3426", shade: "#3A2018", top: "#6B3F2E", berry: "#9E1F45" },
    thumb: { body: "#5A3426", top: "#3A1F16", accent: "#9E1F45" },
    badgeTone: "light",
  },
  "lemon-lavender": {
    illustration: {
      variant: "layer",
      colors: {
        base: "#F3E0A0",
        top: "#FFF6DA",
        lemon: "#F2CD5C",
        lemonInner: "#FFF3B0",
        lavender: "#9B7FC4",
      },
    },
    hero: { light: "#FFF8E2", base: "#F3E0A0", shade: "#D6BF78", top: "#FFF6DA", berry: "#ED96D7" },
    thumb: { body: "#F3E0A0", top: "#FFF6DA", accent: "#9B7FC4" },
    badgeTone: "dark",
  },
  "rose-pistachio-petits": {
    illustration: {
      variant: "petits",
      colors: {
        liner: "#ED96D7",
        linerAlt: "#1C1418",
        frosting: "#CFE0B8",
        frostingAlt: "#FBE3F3",
        rose: "#E78FB3",
      },
    },
    thumb: { body: "#CFE0B8", top: "#E3EDD3", accent: "#E78FB3" },
    badgeTone: "light",
  },
};

const fallback: Artwork = {
  illustration: artwork["strawberry-charlotte"].illustration,
  thumb: artwork["strawberry-charlotte"].thumb,
  badgeTone: "light",
};

/** Whether a Product has artwork of its own in code (the starting Products), rather than the fallback. */
export function hasArtwork(slug: string): boolean {
  return slug in artwork;
}

export function getArtwork(slug: string): Artwork {
  return artwork[slug] ?? fallback;
}

/** Hero carousel slides, in order. Names and prices come from the catalogue. */
export const heroSlides = [
  { slug: "strawberry-charlotte", notes: "Vanilla chiffon, strawberries, chantilly", panel: "#ED96D7" },
  { slug: "midnight-chocolate", notes: "Dark cocoa, ganache, cherries", panel: "#F3C4E2" },
  { slug: "lemon-lavender", notes: "Lemon curd, lavender buttercream", panel: "#F8D9EC" },
] as const;
