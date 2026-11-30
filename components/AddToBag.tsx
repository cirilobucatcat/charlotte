"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { buttonClasses } from "./Button";
import { CheckIcon, PlusIcon } from "./icons";

/**
 * Quick add from a product card: adds one of the default Size and Options,
 * which the server works out and passes in. `outline` is the desktop pill;
 * `icon` is the 44px "+" on mobile cards. A Sold out Product gets a disabled
 * button whose label says why.
 */
export function QuickAddButton({
  slug,
  name,
  sizeId,
  options,
  soldOut,
  variant,
  className,
}: {
  slug: string;
  name: string;
  sizeId: string;
  options: Record<string, string>;
  soldOut: boolean;
  variant: "outline" | "icon";
  className?: string;
}) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // Pages stay mounted but hidden (<Activity>), so reset on hide as well as unmount.
  useLayoutEffect(
    () => () => {
      window.clearTimeout(timer.current);
      setAdded(false);
    },
    [],
  );

  function handleClick() {
    add({ slug, name, sizeId, options, message: "", date: "", qty: 1 });
    setAdded(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(false), 1600);
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={soldOut}
        aria-label={soldOut ? `${name} is sold out` : added ? `${name} added to bag` : `Add ${name} to bag`}
        className={cn(
          "flex size-11 cursor-pointer items-center justify-center rounded-full bg-ink text-ground disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
      >
        {added ? <CheckIcon size={18} /> : <PlusIcon size={18} />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={soldOut}
      className={buttonClasses("outline", className)}
    >
      <span aria-live="polite">{soldOut ? "Sold out" : added ? "Added to bag" : "Add to bag"}</span>
    </button>
  );
}
