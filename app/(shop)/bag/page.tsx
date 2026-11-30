import type { Metadata } from "next";
import { BagView, type BagAppearance } from "@/components/BagView";
import { getArtwork } from "@/lib/artwork";
import { toBagProduct, tintColor } from "@/lib/catalogue";
import { getCatalogue } from "@/lib/catalogue-data";

export const metadata: Metadata = {
  title: "Your bag",
};

/**
 * The Bag lives in the browser, so the server cannot know which Products it
 * holds. It passes what BagView needs to match and price any line: every
 * visible Product's Sizes, Options and look. A Product missing from this list
 * is Hidden or gone, which makes its Bag lines unavailable.
 */
export default async function BagPage() {
  const { products } = await getCatalogue();
  const appearance: BagAppearance = Object.fromEntries(
    products.map((p) => [p.slug, { tint: tintColor(p.tint), thumb: getArtwork(p.slug).thumb, image: p.photos[0]?.url }]),
  );

  return <BagView catalogue={products.map(toBagProduct)} appearance={appearance} />;
}
