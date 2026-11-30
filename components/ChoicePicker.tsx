"use client";

import { cn } from "@/lib/cn";
import type { CatalogueChoiceGroup } from "@/lib/catalogue";

/** One pill-chip picker for a Choice group, labelled with the group's name; the selected Option is ink-filled. */
export function ChoicePicker({
  group,
  value,
  onChange,
}: {
  group: CatalogueChoiceGroup;
  /** The selected Option's id. */
  value: string;
  onChange: (optionId: string) => void;
}) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-3.5 text-xs font-medium uppercase tracking-[0.2em]">{group.name}</legend>
      <div className="flex flex-wrap gap-2.5">
        {group.options.map((option) => {
          const active = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={cn(
                "h-11 cursor-pointer rounded-full border px-5 text-sm transition-colors",
                active ? "border-ink bg-ink text-ground" : "border-line bg-transparent text-ink hover:border-muted",
              )}
            >
              {option.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
