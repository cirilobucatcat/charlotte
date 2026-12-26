"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setProductStatus } from "@/app/admin/(frame)/inventory/actions";
import { STATUSES, type Status } from "@/lib/catalogue";
import { STATUS_LABELS } from "@/lib/inventory";
import { SegmentedControl } from "./SegmentedControl";

/**
 * A Product's Status as a segmented control. Tapping saves straight away: the control moves at
 * once, and if the server refuses (a Product with no photo and no built-in artwork stays Hidden) or fails it moves back and says why (the form error state: a
 * `rose` line under the control, announced).
 */
export function StatusControl({ productId, productName, status }: { productId: string; productName: string; status: Status }) {
  // What the server last confirmed. It follows the page's data when that changes (after an edit).
  const [saved, setSaved] = useState(status);
  const [seen, setSeen] = useState(status);
  if (status !== seen) {
    setSeen(status);
    setSaved(status);
  }
  const [shown, setShown] = useOptimistic(saved);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  function choose(next: Status) {
    if (next === shown) return;
    setError(undefined);
    startTransition(async () => {
      setShown(next);
      try {
        const result = await setProductStatus(productId, next);
        if (result.error) setError(result.error);
        else setSaved(next);
      } catch {
        setError("The Status could not be saved. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl
        label={`Status of ${productName}`}
        options={STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
        value={shown}
        onChange={choose}
      />
      {error && (
        <p role="alert" className="text-[13px] font-normal text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
