import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Underline text field with its label and, when `error` is set, the form error state:
 * the line turns `rose`, the message sits below in `rose` and is announced, and the input is
 * `aria-invalid` and described by it. Error text is always words, never colour alone.
 * Pass the Admin's mistake in plain, calm sentences ("Enter a valid email address.").
 */
export function TextField({
  label,
  error,
  id,
  ...props
}: Omit<ComponentProps<"input">, "className" | "aria-invalid" | "aria-describedby"> & {
  label: string;
  error?: string;
}) {
  const generated = useId();
  const inputId = id ?? generated;
  const errorId = `${inputId}-error`;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-xs font-medium tracking-[0.2em] uppercase">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "h-12 border-0 border-b bg-transparent p-0 text-[17px] font-light text-ink placeholder:text-muted",
          error ? "border-rose" : "border-ink",
        )}
        {...props}
      />
      {error && (
        <p id={errorId} role="alert" className="text-[13px] font-normal text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
