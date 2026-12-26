import Image from "next/image";
import { getArtwork } from "@/lib/artwork";
import { cn } from "@/lib/cn";
import { Arch } from "./Arch";
import { CardCake } from "./illustrations/CardCake";

/**
 * A product inside its arch. Renders the photo when `image` is given,
 * otherwise the flat illustration (keyed by slug) on the product's tint;
 * the 3/4 arch keeps the layout identical either way.
 */
export function ProductMedia({
  slug,
  tint,
  image,
  alt = "",
  ratio = "aspect-3/4",
  className,
  sizes = "(min-width: 768px) 320px, 50vw",
}: {
  slug: string;
  /** The Tint's hex colour. */
  tint: string;
  image?: string;
  /** The photo's alt text; empty when the surrounding link already names the Product. */
  alt?: string;
  /** The arch's shape: the card's 3/4, or the product page's 4/5. */
  ratio?: "aspect-3/4" | "aspect-4/5";
  className?: string;
  sizes?: string;
}) {
  const { illustration } = getArtwork(slug);
  return (
    <Arch className={cn(ratio, className)} style={{ backgroundColor: tint }}>
      {image ? (
        <Image src={image} alt={alt} fill sizes={sizes} className="object-cover object-bottom" />
      ) : (
        <CardCake
          variant={illustration.variant}
          colors={illustration.colors}
          className={cn("mb-[8%] block h-auto", illustration.variant === "petits" ? "w-[88%]" : "w-[84%]")}
        />
      )}
    </Arch>
  );
}
