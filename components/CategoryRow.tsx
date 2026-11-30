"use client";

import { useActionState, useState, useTransition } from "react";
import {
  deleteCategoryAction,
  moveCategoryAction,
  renameCategoryAction,
  setCategoryHiddenAction,
  type CategoryFormState,
} from "@/app/admin/inventory/categories/actions";
import { deleteBlocker } from "@/lib/categories";
import { Button } from "./Button";
import { CategoryFields } from "./CategoryFields";
import { MoveButtons, rowButtonClass } from "./MoveButtons";

type Category = { id: string; name: string; shortName: string | null; hidden: boolean; productCount: number };

/**
 * One Category on the Categories screen: its names and Product count, and what an Admin can do to
 * it: move it up or down, rename it, hide or show it, delete it. Each change is saved straight
 * away. Delete is disabled, with the reason and the count, until no Product belongs to the Category.
 */
export function CategoryRow({ category, isFirst, isLast }: { category: Category; isFirst: boolean; isLast: boolean }) {
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const blocker = deleteBlocker(category.productCount);
  const blockerId = `delete-blocker-${category.id}`;

  function run(action: () => Promise<{ error?: string }>, done?: string) {
    setError(undefined);
    setNotice(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.error) setError(result.error);
        else setNotice(done);
      } catch {
        setError("That could not be saved. Check your connection and try again.");
      }
    });
  }

  return (
    <li className="flex flex-col gap-4 border-t border-line py-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-serif text-[28px] leading-[1.05] font-normal">{category.name}</h2>
        {category.hidden && (
          <span className="rounded-full border border-line px-3 py-1 text-xs font-medium tracking-[0.16em] text-muted uppercase">
            Hidden
          </span>
        )}
      </div>
      <p className="text-[13px] font-light text-muted">
        Filter: {category.shortName ?? `${category.name} (same as the name)`}
        <span aria-hidden="true"> · </span>
        {category.productCount} {category.productCount === 1 ? "Product" : "Products"}
      </p>
      {category.hidden && (
        <p className="text-[13px] font-light text-muted">
          Hidden from the shop, with its Products. Their own Status is unchanged.
        </p>
      )}

      {renaming ? (
        <RenameForm
          category={category}
          onDone={(message) => {
            setRenaming(false);
            setNotice(message);
          }}
          onCancel={() => setRenaming(false)}
        />
      ) : (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-1">
          <MoveButtons id={category.id} name={category.name} action={moveCategoryAction} isFirst={isFirst} isLast={isLast} />
          <button
            type="button"
            className={rowButtonClass}
            disabled={pending}
            aria-label={`Rename ${category.name}`}
            onClick={() => {
              setNotice(undefined);
              setError(undefined);
              setRenaming(true);
            }}
          >
            Rename
          </button>
          <button
            type="button"
            className={rowButtonClass}
            disabled={pending}
            aria-label={`${category.hidden ? "Show" : "Hide"} ${category.name}`}
            onClick={() =>
              run(
                () => setCategoryHiddenAction(category.id, !category.hidden),
                category.hidden ? `${category.name} is shown again.` : `${category.name} is hidden.`,
              )
            }
          >
            {category.hidden ? "Show" : "Hide"}
          </button>
          {confirming ? (
            <div role="group" aria-label={`Delete ${category.name}?`} className="flex flex-wrap items-center gap-x-4">
              <span className="text-[15px] font-light">Delete {category.name}? This cannot be undone.</span>
              <Button
                variant="outline"
                disabled={pending}
                aria-label={`Confirm delete ${category.name}`}
                onClick={() => {
                  setConfirming(false);
                  run(() => deleteCategoryAction(category.id));
                }}
              >
                Delete
              </Button>
              <button type="button" className={rowButtonClass} onClick={() => setConfirming(false)}>
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={rowButtonClass}
              disabled={pending || blocker !== null}
              aria-label={`Delete ${category.name}`}
              aria-describedby={blocker ? blockerId : undefined}
              onClick={() => setConfirming(true)}
            >
              Delete
            </button>
          )}
        </div>
      )}

      {blocker && !renaming && (
        <p id={blockerId} className="text-[13px] font-light text-muted">
          Delete is unavailable. {blocker}
        </p>
      )}
      {error && (
        <p role="alert" className="text-[13px] font-normal text-rose">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="flex items-start gap-3 text-[15px] leading-[1.7] font-light">
          <span aria-hidden="true" className="mt-[11px] size-2 flex-none rounded-full bg-pink" />
          {notice}
        </p>
      )}
    </li>
  );
}

/** Rename in place: both names, saved with the form's own button. */
function RenameForm({
  category,
  onDone,
  onCancel,
}: {
  category: Category;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const [state, action, pending] = useActionState<CategoryFormState, FormData>(async (previous, formData) => {
    const next = await renameCategoryAction(previous, formData);
    if (next.saved) onDone(next.saved);
    return next;
  }, {});

  return (
    <form action={action} noValidate aria-label={`Rename ${category.name}`} className="flex max-w-[520px] flex-col gap-8">
      <input type="hidden" name="id" value={category.id} />
      {state.error && (
        <p role="alert" className="text-[15px] font-normal text-rose">
          {state.error}
        </p>
      )}
      <CategoryFields state={state} name={category.name} shortName={category.shortName ?? ""} />
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving" : "Save names"}
        </Button>
        <button type="button" className={rowButtonClass} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
