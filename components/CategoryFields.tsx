import type { CategoryFormState } from "@/app/admin/(frame)/inventory/categories/actions";
import { TextField } from "./TextField";

/**
 * The two names a Category has: its name, and an optional short name that the shop's filter shows
 * instead (it falls back to the name). Shared by "New Category" and rename; both keep what was
 * typed when something is wrong.
 */
export function CategoryFields({ state, name = "", shortName = "" }: { state: CategoryFormState; name?: string; shortName?: string }) {
  return (
    <>
      <TextField
        label="Name"
        name="name"
        defaultValue={state.values?.name ?? name}
        error={state.errors?.name}
        autoComplete="off"
        placeholder="Cupcakes"
      />
      <TextField
        label="Short name"
        name="shortName"
        defaultValue={state.values?.shortName ?? shortName}
        error={state.errors?.shortName}
        autoComplete="off"
        placeholder="Cupcakes"
      />
      <p className="-mt-4 text-[13px] font-light text-muted">
        The shop&apos;s filter uses the short name. Leave it empty to use the name.
      </p>
    </>
  );
}
