"use client";

import { useActionState } from "react";
import { createCategoryAction, type CategoryFormState } from "@/app/admin/(frame)/inventory/categories/actions";
import { Button } from "./Button";
import { CategoryFields } from "./CategoryFields";

/**
 * "New Category": a name and an optional short name. It works without JavaScript (the form posts
 * to the server action), validates on the server and keeps what was typed. A saved one goes to the
 * end of the list and starts shown.
 */
export function NewCategoryForm() {
  const [state, action, pending] = useActionState<CategoryFormState, FormData>(createCategoryAction, {});

  return (
    <form action={action} noValidate aria-label="New Category" className="flex max-w-[520px] flex-col gap-8">
      {state.error && (
        <p role="alert" className="text-[15px] font-normal text-rose">
          {state.error}
        </p>
      )}
      <CategoryFields state={state} />
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Adding" : "Add Category"}
        </Button>
      </div>
      {state.saved && (
        <p role="status" className="flex items-start gap-3 text-[15px] leading-[1.7] font-light">
          <span aria-hidden="true" className="mt-[11px] size-2 flex-none rounded-full bg-pink" />
          {state.saved}
        </p>
      )}
    </form>
  );
}
