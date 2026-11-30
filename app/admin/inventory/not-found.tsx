import Link from "next/link";
import { Eyebrow } from "@/components/Eyebrow";
import { INVENTORY_PATH } from "@/lib/admin-paths";

/** A Product that does not exist, inside Inventory's own layout (not the storefront's). */
export default function InventoryNotFound() {
  return (
    <section className="flex flex-col gap-5">
      <Eyebrow line>Inventory</Eyebrow>
      <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
        Product not <em className="text-rose">found</em>
      </h1>
      <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
        There is no Product at this address. It may have been mistyped.
      </p>
      <Link
        href={INVENTORY_PATH}
        className="link-wipe inline-flex h-11 items-center self-start text-[13px] font-medium tracking-[0.16em] uppercase"
      >
        Back to Inventory
      </Link>
    </section>
  );
}
