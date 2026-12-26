"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { createProductAction, type NewProductState } from "@/app/admin/(frame)/inventory/actions";
import { INVENTORY_PATH } from "@/lib/admin-paths";
import { tintColor } from "@/lib/catalogue";
import { AdminColumns } from "./AdminColumns";
import { Arch } from "./Arch";
import { Button } from "./Button";
import { SelectField } from "./FormFields";
import { TextField } from "./TextField";
import { TextLink } from "./TextLink";

/**
 * "New Product": a name and a Category. It works without JavaScript (the form posts to the server
 * action), validates on the server and keeps what was typed. The new Product starts Hidden and its
 * edit form opens.
 */
export function NewProductForm({
  categories,
  heading,
}: {
  categories: { id: string; name: string; hidden: boolean }[];
  heading: ReactNode;
}) {
  const [state, action, pending] = useActionState<NewProductState, FormData>(createProductAction, {});

  const formId = useId();
  const [name, setName] = useState(state.values?.name ?? "");
  // The button is beside the preview, or in the bottom bar on narrower screens; both send the form.
  const create = (
    <Button type="submit" form={formId} disabled={pending} className="w-full">
      {pending ? "Creating" : "Create Product"}
    </Button>
  );

  return (
    <AdminColumns
      bar={create}
      details={
        <div className="flex max-w-[420px] flex-col gap-6">
          <figure className="m-0 flex flex-col gap-3">
            {/* A new Product has the strawberry Tint and no photo until it is edited. */}
            <Arch className="aspect-3/4 w-full max-w-[220px]" style={{ backgroundColor: tintColor("strawberry") }}>
              <span className="mb-[40%] px-4 text-center text-[13px] font-light text-muted">No photo yet</span>
            </Arch>
            <figcaption className="font-serif text-[28px] leading-[1.05] break-words">{name || "Your new Product"}</figcaption>
          </figure>
          <p className="text-[15px] font-light">
            <span className="mr-3 text-xs font-medium tracking-[0.2em] uppercase">Status</span>
            Hidden
          </p>
          <p className="text-[13px] font-light text-muted">
            The Product starts Hidden. Add its photo, Sizes and details next, then change its Status when it is ready.
          </p>
          <div className="max-lg:hidden">{create}</div>
        </div>
      }
    >
      <div className="flex flex-col gap-12">
        {heading}
        <form id={formId} action={action} noValidate className="flex max-w-[520px] flex-col gap-8">
          {state.error && (
            <p role="alert" className="text-[15px] font-normal text-rose">
              {state.error}
            </p>
          )}
          <TextField
            label="Name"
            name="name"
            defaultValue={state.values?.name ?? ""}
            onChange={(e) => setName(e.target.value)}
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
          <TextLink href={INVENTORY_PATH} className="inline-flex h-11 items-center self-start">
            Back to Inventory
          </TextLink>
        </form>
      </div>
    </AdminColumns>
  );
}
