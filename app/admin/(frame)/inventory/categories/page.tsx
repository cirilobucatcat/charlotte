import { AdminColumns } from "@/components/AdminColumns";
import { CategoryRow } from "@/components/CategoryRow";
import { Eyebrow } from "@/components/Eyebrow";
import { NewCategoryForm } from "@/components/NewCategoryForm";
import { requireAdmin } from "@/lib/admin";
import { getCategoryRows } from "@/lib/inventory-data";

export default async function CategoriesPage() {
  await requireAdmin();
  const categories = await getCategoryRows();

  return (
    <AdminColumns
      details={
        <section aria-labelledby="new-category" className="flex flex-col gap-8">
          <h2 id="new-category" className="font-serif text-[28px] leading-[1.05] font-normal">
            New Category
          </h2>
          <NewCategoryForm />
        </section>
      }
    >
      <div className="flex flex-col gap-12">
        <section className="flex flex-col gap-5">
          <Eyebrow line>Groups of Products</Eyebrow>
          <h1 className="font-serif text-[clamp(48px,5.6vw,80px)] leading-[0.95] font-normal tracking-[-0.02em]">
            Your <em className="text-rose">Categories</em>
          </h1>
          <p className="max-w-[520px] text-lg leading-[1.7] font-light text-muted">
            The shop lists Categories in this order, and the Products in each in the order set on the Products list.
            Hiding a Category hides its Products too.
          </p>
        </section>

        <section aria-label="All Categories" className="flex flex-col gap-2">
          {categories.length === 0 ? (
            <p className="text-[15px] font-light text-muted">There are no Categories yet.</p>
          ) : (
            <ol className="flex flex-col border-b border-line">
              {categories.map((category, i) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  isFirst={i === 0}
                  isLast={i === categories.length - 1}
                />
              ))}
            </ol>
          )}
        </section>
      </div>
    </AdminColumns>
  );
}
