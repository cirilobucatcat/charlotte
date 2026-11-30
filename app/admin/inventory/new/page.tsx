import { Eyebrow } from "@/components/Eyebrow";
import { NewProductForm } from "@/components/NewProductForm";
import { TextLink } from "@/components/TextLink";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { getCategoryOptions } from "@/lib/inventory-data";

export default async function NewProductPage() {
  await requireAdmin();
  const categories = await getCategoryOptions();

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-5">
        <TextLink href={INVENTORY_PATH} className="inline-flex h-11 items-center self-start">
          Inventory
        </TextLink>
        <Eyebrow line>A new Product</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
          New <em className="text-rose">Product</em>
        </h1>
        <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
          Choose a name and a Category. Its address is made from the name and never changes.
        </p>
      </section>
      <NewProductForm categories={categories} />
    </div>
  );
}
