import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Eyebrow } from "@/components/Eyebrow";
import { ProductEditForm } from "@/components/ProductEditForm";
import { TextLink } from "@/components/TextLink";
import { Button } from "@/components/Button";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { getEditableProduct } from "@/lib/inventory-data";
import { duplicateProductAction } from "../actions";

export default async function EditProductPage({ params }: PageProps<"/admin/inventory/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const product = await getEditableProduct(id);
  if (!product) notFound();
  // The Product's address in full, on the origin the Admin is using.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  // One accent word in the headline: the last word of the name.
  const words = product.values.name.trim().split(/\s+/);
  const accent = words.length > 1 ? words.pop() : undefined;
  const leading = words.join(" ");

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <TextLink href={INVENTORY_PATH} className="inline-flex h-11 items-center">
            Inventory
          </TextLink>
          {/* Copies the saved Product (not its photos); the copy starts Hidden and opens here. */}
          <form action={duplicateProductAction.bind(null, product.id)}>
            <Button type="submit" variant="outline">
              Duplicate
            </Button>
          </form>
        </div>
        <Eyebrow line>Edit a Product</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
          {leading}
          {accent && (
            <>
              {" "}
              <em className="text-rose">{accent}</em>
            </>
          )}
        </h1>
      </section>
      <ProductEditForm
        // A fresh form for each Product, so one Product's edits never carry into another's.
        key={product.id}
        productId={product.id}
        slug={product.slug}
        origin={`${proto}://${host}`}
        initial={product.values}
        categories={product.categories}
        initialPhotos={product.photos}
        hasArtwork={product.hasArtwork}
      />
    </div>
  );
}
