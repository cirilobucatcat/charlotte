import { CategoryRow } from "@/components/CategoryRow";
import { Eyebrow } from "@/components/Eyebrow";
import { NewCategoryForm } from "@/components/NewCategoryForm";
import { TextLink } from "@/components/TextLink";
import { requireAdmin } from "@/lib/admin";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { getCategoryRows } from "@/lib/inventory-data";

export default async function CategoriesPage() {
  await requireAdmin();
  const categories = await getCategoryRows();

  return (
    <div className="flex flex-col gap-12 md:gap-[72px]">
      <section className="flex flex-col gap-5">
        <TextLink href={INVENTORY_PATH} className="inline-flex h-11 items-center self-start">
          Inventory
        </TextLink>
        <Eyebrow line>Groups of Products</Eyebrow>
        <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
          Your <em className="text-rose">Categories</em>
        </h1>
        <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
          The shop lists Categories in this order, and the Products in each in the order set on the Inventory list. Hiding
          a Category hides its Products too.
        </p>
      </section>

      <section aria-labelledby="new-category" className="flex flex-col gap-8">
        <h2 id="new-category" className="font-serif text-[28px] leading-[1.05] font-normal">
          New Category
        </h2>
        <NewCategoryForm />
      </section>

      <section aria-labelledby="all-categories" className="flex flex-col gap-2">
        <h2 id="all-categories" className="sr-only">
          All Categories
        </h2>
        {categories.length === 0 ? (
          <p className="text-[15px] font-light text-muted">There are no Categories yet.</p>
        ) : (
          <ol className="flex flex-col border-b border-line">
            {categories.map((category, i) => (
              <CategoryRow key={category.id} category={category} isFirst={i === 0} isLast={i === categories.length - 1} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
