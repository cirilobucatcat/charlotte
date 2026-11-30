import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * The rest of Inventory's form fields, beside `TextField`. Every one follows the same form error
 * state: when `error` is set the line turns `rose`, the message sits underneath in `rose`, is
 * announced (`role="alert"`) and is linked with `aria-describedby`, and the control is
 * `aria-invalid`. Messages are plain sentences, never colour alone.
 */

const labelClass = "text-xs font-medium tracking-[0.2em] uppercase";
const lineClass = "w-full border-0 border-b bg-transparent text-[17px] font-light text-ink placeholder:text-muted";

/** The message under a field. Its `id` is what the error summary links to. */
export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="text-[13px] font-normal text-rose">
      {children}
    </p>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  id,
  ...props
}: Omit<ComponentProps<"textarea">, "className" | "aria-invalid" | "aria-describedby"> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className={labelClass}>
        {label}
      </label>
      <textarea
        id={fieldId}
        rows={4}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined}
        className={cn(lineClass, "min-h-24 resize-y px-0 py-2.5 leading-[1.7]", error ? "border-rose" : "border-ink")}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-[13px] font-light text-muted">
          {hint}
        </p>
      )}
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

export function SelectField({
  label,
  error,
  id,
  children,
  ...props
}: Omit<ComponentProps<"select">, "className" | "aria-invalid" | "aria-describedby"> & {
  label: string;
  error?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  const errorId = `${fieldId}-error`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className={labelClass}>
        {label}
      </label>
      <select
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(lineClass, "h-12 cursor-pointer p-0", error ? "border-rose" : "border-ink")}
        {...props}
      >
        {children}
      </select>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

/** A pill you tick or pick: a checkbox (Tags, "Sample price") or a radio (Tint). The input is visually hidden but keeps focus. */
export function ChipInput({
  type,
  swatch,
  children,
  ...props
}: Omit<ComponentProps<"input">, "className" | "children"> & {
  type: "checkbox" | "radio";
  /** A colour shown beside the name, so a choice is never colour alone. */
  swatch?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex h-11 cursor-pointer items-center gap-3 rounded-full border border-line px-4 text-sm transition-colors outline-offset-3 outline-rose hover:border-muted has-checked:border-ink has-checked:bg-surface has-focus-visible:outline-2">
      <input type={type} className="sr-only" {...props} />
      {swatch && (
        <span aria-hidden="true" className="size-4 flex-none rounded-full border border-line" style={{ backgroundColor: swatch }} />
      )}
      {children}
    </label>
  );
}

/** A plain checkbox with its label beside it, 44px tall. */
export function CheckboxField({ label, ...props }: Omit<ComponentProps<"input">, "className" | "type"> & { label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-light">
      <input type="checkbox" className="size-5 flex-none cursor-pointer accent-ink" {...props} />
      {label}
    </label>
  );
}

/** An on/off switch with its label beside it. */
export function SwitchField({ label, ...props }: Omit<ComponentProps<"input">, "className" | "type" | "role"> & { label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-4 text-[15px] font-light">
      <input type="checkbox" role="switch" className="peer sr-only" {...props} />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 flex-none rounded-full border border-ink transition-colors outline-offset-3 outline-rose peer-checked:bg-ink peer-focus-visible:outline-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-ground motion-reduce:transition-none motion-reduce:after:transition-none"
      />
      {label}
    </label>
  );
}
