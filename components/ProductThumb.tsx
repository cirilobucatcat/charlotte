import { getArtwork } from "@/lib/artwork";
import { tintColor } from "@/lib/catalogue";
import { MiniCake } from "./illustrations/CardCake";

/**
 * A Product's mini arch for Inventory: the built-in artwork thumbnail on its Tint. Photos will
 * take its place when Products have them (the first photo is the main image).
 */
export function ProductThumb({ slug, tint }: { slug: string; tint: string }) {
  const { thumb } = getArtwork(slug);
  return (
    <span
      aria-hidden="true"
      className="flex h-20 w-16 flex-none items-end justify-center overflow-hidden rounded-arch"
      style={{ backgroundColor: tintColor(tint) }}
    >
      <MiniCake {...thumb} className="mb-1.5 h-auto w-[52px]" />
    </span>
  );
}
