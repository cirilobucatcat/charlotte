import type { Ref } from "react";

export type ErrorEntry = { id: string; label: string; message: string };

/**
 * The summary at the top of a long form that was not sent: how many things to fix, each a link to
 * its field. The form focuses it through `ref`, and shows the message beside each field too.
 */
export function ErrorSummary({
  ref,
  errors,
  before,
}: {
  ref: Ref<HTMLDivElement>;
  errors: ErrorEntry[];
  /** What the fixes stand in the way of: "saving", "paying". */
  before: string;
}) {
  if (errors.length === 0) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex flex-col gap-3 border border-rose px-5 py-5 text-[15px] font-normal text-rose"
    >
      <p>
        {errors.length === 1
          ? `There is 1 thing to fix before ${before}:`
          : `There are ${errors.length} things to fix before ${before}:`}
      </p>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        {errors.map(({ id, label, message }) => (
          <li key={id}>
            <a href={`#${id}`} className="underline underline-offset-4">
              {label}
            </a>
            : {message}
          </li>
        ))}
      </ul>
    </div>
  );
}
