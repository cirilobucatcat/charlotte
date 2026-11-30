import Link from "next/link";
import { notFound } from "next/navigation";
import { Eyebrow } from "@/components/Eyebrow";
import { ProductEditForm } from "@/components/ProductEditForm";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { getEditableProduct } from "@/lib/inventory-data";

export default async function EditProductPage({ params }: PageProps<"/admin/inventory/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const product = await getEditableProduct(id);
  if (!product) notFound();

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-5">
        <Link
          href={INVENTORY_PATH}
          className="link-wipe inline-flex h-11 items-center self-start text-[13px] font-medium tracking-[0.16em] uppercase"
        >
          Inventory
        </Link>
        <Eyebrow line>Edit a Product</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
          {product.values.name}
        </h1>
      </section>
      <ProductEditForm
        // A fresh form for each Product, so one Product's edits never carry into another's.
        key={product.id}
        productId={product.id}
        slug={product.slug}
        initial={product.values}
        categories={product.categories}
      />
    </div>
  );
}
