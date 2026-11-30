"use client";

import { useActionState } from "react";
import { createProductAction, type NewProductState } from "@/app/admin/inventory/actions";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { Button } from "./Button";
import { SelectField } from "./FormFields";
import { TextField } from "./TextField";
import { TextLink } from "./TextLink";

/**
 * "New Product": a name and a Category. It works without JavaScript (the form posts to the server
 * action), validates on the server and keeps what was typed. The new Product starts Hidden and its
 * edit form opens.
 */
export function NewProductForm({ categories }: { categories: { id: string; name: string; hidden: boolean }[] }) {
  const [state, action, pending] = useActionState<NewProductState, FormData>(createProductAction, {});

  return (
    <form action={action} noValidate className="flex max-w-[520px] flex-col gap-8">
      {state.error && (
        <p role="alert" className="text-[15px] font-normal text-rose">
          {state.error}
        </p>
      )}
      <TextField
        label="Name"
        name="name"
        defaultValue={state.values?.name ?? ""}
        error={state.errors?.name}
        autoComplete="off"
        placeholder="Vanilla Cupcakes"
      />
      <SelectField
        label="Category"
        name="categoryId"
        defaultValue={state.values?.categoryId || categories[0]?.id}
        error={state.errors?.categoryId}
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.hidden ? " (hidden)" : ""}
          </option>
        ))}
      </SelectField>
      <p className="text-[13px] font-light text-muted">
        The Product starts Hidden. Add its photo, Sizes and details next, then change its Status when it is ready.
      </p>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Creating" : "Create Product"}
        </Button>
        <TextLink href={INVENTORY_PATH} className="inline-flex h-11 items-center">
          Back to Inventory
        </TextLink>
      </div>
    </form>
  );
}
