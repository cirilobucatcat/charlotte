import { AdminColumns } from "@/components/AdminColumns";
import { Eyebrow } from "@/components/Eyebrow";
import { TextLink } from "@/components/TextLink";
import { INVENTORY_PATH } from "@/lib/admin-paths";

/** A Product that does not exist, inside the frame of Charlotte's admin. */
export default function InventoryNotFound() {
  return (
    <AdminColumns>
      <section className="flex flex-col gap-5">
        <Eyebrow line>Inventory</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
          Product not <em className="text-rose">found</em>
        </h1>
        <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
          There is no Product at this address. It may have been mistyped.
        </p>
        <TextLink href={INVENTORY_PATH} className="inline-flex h-11 items-center self-start">
          Back to Inventory
        </TextLink>
      </section>
    </AdminColumns>
  );
}
