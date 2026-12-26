"use client";

import { useState, useTransition } from "react";

/** A quiet uppercase text button, 44px tall: the row controls on Inventory's lists. */
export const rowButtonClass =
  "h-11 min-w-11 cursor-pointer text-[13px] font-medium tracking-[0.16em] uppercase transition-colors enabled:hover:text-rose disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60";

/**
 * Up and Down for one item in an ordered list (a Category, or a Product within its Category). The
 * server moves it one place from the order it has saved and refreshes the page; this only says
 * where, and shows why when it cannot (the form error state: a `rose` `role="alert"` line).
 * `name` makes each button's label specific ("Move Midnight Chocolate up").
 */
export function MoveButtons({
  id,
  name,
  action,
  isFirst,
  isLast,
}: {
  id: string;
  name: string;
  action: (id: string, direction: "up" | "down") => Promise<{ error?: string }>;
  isFirst: boolean;
  isLast: boolean;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function move(direction: "up" | "down") {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action(id, direction);
        if (result.error) setError(result.error);
      } catch {
        setError("It could not be moved. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-x-3">
        <button
          type="button"
          className={rowButtonClass}
          disabled={pending || isFirst}
          aria-label={`Move ${name} up`}
          onClick={() => move("up")}
        >
          Up
        </button>
        <button
          type="button"
          className={rowButtonClass}
          disabled={pending || isLast}
          aria-label={`Move ${name} down`}
          onClick={() => move("down")}
        >
          Down
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[13px] font-normal text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
