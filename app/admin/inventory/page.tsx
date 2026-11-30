import { Eyebrow } from "@/components/Eyebrow";
import { requireAdmin } from "@/lib/admin";

// A placeholder until the Inventory list arrives (slice 3 of the Inventory feature).
export default async function InventoryPage() {
  await requireAdmin();

  return (
    <section className="flex flex-col gap-5">
      <Eyebrow line>Products and Categories</Eyebrow>
      <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
        Your <em className="text-rose">Inventory</em>
      </h1>
      <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
        You are signed in. The list of Products will appear here.
      </p>
    </section>
  );
}
