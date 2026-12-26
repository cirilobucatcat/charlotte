"use client";

import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from "react";
import { moveProductAction } from "@/app/admin/(frame)/inventory/actions";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { tintColor } from "@/lib/catalogue";
import { cn } from "@/lib/cn";
import { formatPrice, pluralize } from "@/lib/format";
import { filterInventory, STATUS_LABELS, type InventoryCategory, type InventoryProduct } from "@/lib/inventory";
import { ButtonLink } from "./Button";
import { MoveButtons } from "./MoveButtons";
import { ProductMedia } from "./ProductMedia";
import { ProductThumb } from "./ProductThumb";
import { StatusControl } from "./StatusControl";
import { TextField } from "./TextField";

/*
 * The Products list and the details of the chosen one. They sit in different columns of the frame,
 * so which Product is chosen is shared through context; the Products themselves arrive as props.
 */

const Selection = createContext<{
  selectedId: string | null;
  choose: (id: string) => void;
  detailsRef: RefObject<HTMLDivElement | null>;
} | null>(null);

function useSelection() {
  const selection = useContext(Selection);
  if (!selection) throw new Error("Wrap the Products list in <ProductSelection>.");
  return selection;
}

export function ProductSelection({ children }: { children: ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailsRef = useRef<HTMLDivElement>(null);

  function choose(id: string) {
    setSelectedId(id);
    // Below `lg` the details are under the list, so bring them into view once they show this Product.
    if (window.matchMedia("(min-width: 64rem)").matches) return;
    requestAnimationFrame(() => {
      detailsRef.current?.focus({ preventScroll: true });
      detailsRef.current?.scrollIntoView({ block: "start" });
    });
  }

  return <Selection.Provider value={{ selectedId, choose, detailsRef }}>{children}</Selection.Provider>;
}

function priceLine(product: InventoryProduct) {
  if (product.fromPriceCents === null) return "No Sizes yet";
  const price = formatPrice(product.fromPriceCents);
  return product.sizeCount > 1 ? `From ${price}` : price;
}

function Price({ product }: { product: InventoryProduct }) {
  return (
    <p className="text-[15px] font-normal">
      {priceLine(product)}
      {product.fromIsSample && <span className="ml-2 text-[13px] font-light text-muted">Sample price</span>}
    </p>
  );
}

/** A search box over one section per Category, each Product a row. */
export function ProductList({ categories }: { categories: InventoryCategory[] }) {
  const [query, setQuery] = useState("");
  if (categories.length === 0) return <p className="text-[15px] font-light text-muted">There are no Categories yet.</p>;

  const searching = query.trim() !== "";
  const shown = filterInventory(categories, query);
  const found = shown.reduce((sum, category) => sum + category.products.length, 0);

  return (
    <div className="flex flex-col gap-12">
      <search className="flex max-w-[520px] flex-col">
        <TextField
          label="Search Products"
          type="search"
          autoComplete="off"
          placeholder="Product name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p role="status" className={cn(searching && found === 0 ? "pt-5 text-[15px] font-light text-muted" : "sr-only")}>
          {searching && (found === 0 ? `No Products match “${query.trim()}”.` : pluralize(found, "Product found", "Products found"))}
        </p>
      </search>
      {shown.map((category) => (
        <section key={category.id} aria-labelledby={`category-${category.id}`} className="flex flex-col">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-5">
            <h2 id={`category-${category.id}`} className="font-serif text-[28px] leading-[1.05] font-normal">
              {category.name}
            </h2>
            {category.hidden && (
              <span className="rounded-full border border-line px-3 py-1 text-xs font-medium tracking-[0.16em] text-muted uppercase">
                Hidden
              </span>
            )}
          </div>
          {category.products.length === 0 ? (
            <p className="border-t border-line py-5 text-[15px] font-light text-muted">No Products in this Category.</p>
          ) : (
            <ul className="flex flex-col border-b border-line">
              {category.products.map((product, i) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  inHiddenCategory={category.hidden}
                  // Moving is by one place among all the Category's Products, so not while some are out of view.
                  movable={!searching}
                  isFirst={i === 0}
                  isLast={i === category.products.length - 1}
                />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** The name chooses the Product (its button is stretched over the row); Up and Down sit above it. */
function ProductRow({
  product,
  inHiddenCategory,
  movable,
  isFirst,
  isLast,
}: {
  product: InventoryProduct;
  inHiddenCategory: boolean;
  movable: boolean;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { selectedId, choose } = useSelection();
  const selected = selectedId === product.id;

  return (
    <li className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line py-5">
      <div className="flex min-w-0 flex-1 basis-56 items-center gap-4">
        <ProductThumb slug={product.slug} tint={product.tint} image={product.photoUrl} />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-serif text-[22px] leading-[1.05] font-normal">
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => choose(product.id)}
              className={cn(
                "cursor-pointer text-left transition-colors after:absolute after:inset-0 hover:text-rose",
                selected && "text-rose",
              )}
            >
              {product.name}
            </button>
          </h3>
          <Price product={product} />
          <p className="flex items-center gap-2 text-[13px] font-light text-muted">
            {selected && <span aria-hidden="true" className="size-2 flex-none rounded-full bg-pink" />}
            {STATUS_LABELS[product.status]}
          </p>
          {inHiddenCategory && <p className="text-[13px] font-light text-muted">In a hidden Category, so not in the shop</p>}
        </div>
      </div>
      {movable && (
        <div className="relative z-10">
          <MoveButtons id={product.id} name={product.name} action={moveProductAction} isFirst={isFirst} isLast={isLast} />
        </div>
      )}
    </li>
  );
}

/** The chosen Product: its preview, price and Status, and the way to its edit page. */
export function ProductDetails({ products }: { products: InventoryProduct[] }) {
  const { selectedId, detailsRef } = useSelection();
  const product = products.find((p) => p.id === selectedId);

  return (
    <div ref={detailsRef} tabIndex={-1} className="flex max-w-[420px] scroll-mt-6 flex-col gap-5 outline-none">
      {!product ? (
        <p className="text-[15px] font-light text-muted">Choose a Product to see it here.</p>
      ) : (
        <>
          <ProductMedia
            slug={product.slug}
            tint={tintColor(product.tint)}
            image={product.photoUrl ?? undefined}
            sizes="220px"
            className="w-full max-w-[220px]"
          />
          <h2 className="font-serif text-[28px] leading-[1.05] font-normal break-words">{product.name}</h2>
          <Price product={product} />
          {/* A Status control for each Product, so one's error line never shows on another. */}
          <StatusControl key={product.id} productId={product.id} productName={product.name} status={product.status} />
          <ButtonLink href={`${INVENTORY_PATH}/${product.id}`} variant="outline" className="self-start">
            Edit Product
          </ButtonLink>
        </>
      )}
    </div>
  );
}
