import Image from "next/image";
import { getArtwork } from "@/lib/artwork";
import { tintColor } from "@/lib/catalogue";
import { MiniCake } from "./illustrations/CardCake";

/**
 * A Product's mini arch for Inventory: its main photo on its Tint, or the built-in artwork
 * thumbnail when it has no photo.
 */
export function ProductThumb({ slug, tint, image }: { slug: string; tint: string; image?: string | null }) {
  const { thumb } = getArtwork(slug);
  return (
    <span
      aria-hidden="true"
      className="relative flex h-20 w-16 flex-none items-end justify-center overflow-hidden rounded-arch"
      style={{ backgroundColor: tintColor(tint) }}
    >
      {image ? (
        <Image src={image} alt="" fill sizes="64px" className="object-cover object-bottom" />
      ) : (
        <MiniCake {...thumb} className="mb-1.5 h-auto w-[52px]" />
      )}
    </span>
  );
}
