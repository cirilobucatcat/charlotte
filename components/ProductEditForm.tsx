"use client";

import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { saveProductForm } from "@/app/admin/(frame)/inventory/actions";
import { STATUSES, TAGS, TINTS, tintColor, type Status, type TagId, type TintKey } from "@/lib/catalogue";
import { STATUS_LABELS } from "@/lib/inventory";
import { NO_IMAGE_MESSAGE, PHOTO_RULES, canLeaveHidden as productCanLeaveHidden, type PhotoView } from "@/lib/photos";
import {
  describeField,
  fieldId,
  moveItem,
  removeOptionAt,
  validateProductForm,
  withDefaultOption,
  type FormErrors,
  type GroupValues,
  type OptionValues,
  type ProductFormValues,
  type SizeValues,
} from "@/lib/product-form";
import { AdminColumns } from "./AdminColumns";
import { Button } from "./Button";
import { ArchPreviews, ProductPhotos } from "./ProductPhotos";
import { Eyebrow } from "./Eyebrow";
import { CheckboxField, ChipInput, FieldError, SelectField, SwitchField, TextAreaField } from "./FormFields";
import { SegmentedControl } from "./SegmentedControl";
import { TextField } from "./TextField";

const TAG_LABELS: Record<TagId, string> = {
  birthdays: "Birthdays",
  weddings: "Weddings",
  eggless: "Eggless",
  "gift-boxes": "Gift boxes",
};

const TINT_LABELS: Record<TintKey, string> = {
  strawberry: "Strawberry",
  chocolate: "Chocolate",
  lemon: "Lemon",
  pistachio: "Pistachio",
};

const newKey = () => crypto.randomUUID();
const newOption = (isDefault = false): OptionValues => ({ key: newKey(), id: null, name: "", isDefault });

/** The Product edit form. Everything is held here and sent in one go; the server checks it all again. */
export function ProductEditForm({
  productId,
  slug,
  origin,
  initial,
  categories,
  initialPhotos,
  hasArtwork,
  heading,
  duplicate,
}: {
  productId: string;
  slug: string;
  /** The site's address as the Admin sees it, to show the Product's full URL. */
  origin: string;
  initial: ProductFormValues;
  categories: { id: string; name: string; hidden: boolean }[];
  initialPhotos: PhotoView[];
  /** Whether the Product has built-in artwork, so it can be shown without a photo. */
  hasArtwork: boolean;
  /** The page's heading, above the form. */
  heading: ReactNode;
  /** The "Duplicate" form, a form of its own in the details column. */
  duplicate: ReactNode;
}) {
  const [values, setValues] = useState(initial);
  // Photos are saved as they change, apart from the rest of the form (see ProductPhotos).
  const [photos, setPhotos] = useState(initialPhotos);
  const canLeaveHidden = productCanLeaveHidden({ photoCount: photos.length, hasArtwork });
  const [statusRefused, setStatusRefused] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const summaryRef = useRef<HTMLDivElement>(null);
  const formId = useId();

  const error = (path: string) => errors[path];
  const id = fieldId;

  /** Change the values; any edit takes back the "Saved" message. */
  function change(update: (current: ProductFormValues) => ProductFormValues) {
    setValues(update);
    setSaved(false);
  }
  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    change((v) => ({ ...v, [key]: value }));

  const updateSize = (index: number, patch: Partial<SizeValues>) =>
    change((v) => ({ ...v, sizes: v.sizes.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));
  const updateGroup = (index: number, patch: Partial<GroupValues>) =>
    change((v) => ({ ...v, groups: v.groups.map((g, i) => (i === index ? { ...g, ...patch } : g)) }));
  const updateOption = (group: number, index: number, patch: Partial<OptionValues>) =>
    updateGroup(group, { options: values.groups[group].options.map((o, i) => (i === index ? { ...o, ...patch } : o)) });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    setFormError(undefined);

    const checked = validateProductForm(values, { categoryIds: categories.map((c) => c.id), canLeaveHidden });
    if (!checked.ok) {
      showErrors(checked.errors);
      return;
    }
    setErrors({});

    startTransition(async () => {
      try {
        const result = await saveProductForm(productId, values);
        if (result.ok) {
          // Carry on from what was saved: new Sizes and Options now have their IDs.
          setValues(result.values);
          setSaved(true);
        } else if (result.errors) {
          showErrors(result.errors);
        } else {
          setFormError(result.error);
        }
      } catch {
        setFormError("The Product could not be saved. Check your connection and try again.");
      }
    });
  }

  function showErrors(next: FormErrors) {
    setErrors(next);
    // Once the summary is on screen, bring it into view for keyboard and screen reader users.
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  const errorEntries = Object.entries(errors);

  // Save and its confirmation: in the details column from `lg`, in the bottom bar below that. Both send the form.
  const save = (
    <div className="flex flex-col gap-3">
      <Button type="submit" form={formId} disabled={pending} className="w-full">
        {pending ? "Saving" : "Save changes"}
      </Button>
      {saved && (
        <p role="status" className="flex items-start gap-3 text-[15px] leading-[1.7] font-light">
          <span aria-hidden="true" className="mt-[11px] size-2 flex-none rounded-full bg-pink" />
          Saved. The shop shows these changes now.
        </p>
      )}
    </div>
  );

  const details = (
    <div className="flex max-w-[420px] flex-col gap-6">
      <ArchPreviews photoUrl={photos[0]?.url} tint={tintColor(values.tint)} hasArtwork={hasArtwork} />
      <div className="flex flex-col gap-2.5">
        <p className="text-xs font-medium tracking-[0.2em] uppercase">Status</p>
        <SegmentedControl
          label="Status"
          describedBy={error("status") ? id("status") : undefined}
          options={STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
          value={values.status as Status}
          onChange={(status) => {
            // A Product with no photo and no built-in artwork has to stay Hidden.
            if (status !== "hidden" && !canLeaveHidden) {
              setStatusRefused(true);
              return;
            }
            setStatusRefused(false);
            set("status", status);
          }}
        />
        <FieldError id={id("status")}>{error("status") ?? (statusRefused ? NO_IMAGE_MESSAGE : undefined)}</FieldError>
        {!canLeaveHidden && !statusRefused && !error("status") && (
          <p className="text-[13px] font-light text-muted">{NO_IMAGE_MESSAGE}</p>
        )}
      </div>
      <div className="max-lg:hidden">{save}</div>
      {duplicate}
    </div>
  );

  return (
    <AdminColumns details={details} bar={save}>
      <div className="flex flex-col gap-12">
        {heading}
    <form
      id={formId}
      onSubmit={submit}
      noValidate
      // Keep a focused field clear of the bottom bar.
      className="flex max-w-[760px] flex-col gap-14 max-lg:[&_button]:scroll-mb-32 max-lg:[&_input]:scroll-mb-32 max-lg:[&_textarea]:scroll-mb-32"
    >
      {errorEntries.length > 0 && (
        <div
          ref={summaryRef}
          role="alert"
          tabIndex={-1}
          className="flex flex-col gap-3 border border-rose px-5 py-5 text-[15px] font-normal text-rose"
        >
          <p>
            {errorEntries.length === 1 ? "There is 1 thing to fix before saving:" : `There are ${errorEntries.length} things to fix before saving:`}
          </p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {errorEntries.map(([path, message]) => (
              <li key={path}>
                <a href={`#${id(path)}`} className="underline underline-offset-4">
                  {describeField(path)}
                </a>
                : {message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {formError && (
        <p role="alert" className="text-[15px] font-normal text-rose">
          {formError}
        </p>
      )}

      <Section title="Details">
        <TextField
          id={id("name")}
          label="Name"
          name="name"
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          error={error("name")}
          autoComplete="off"
        />
        <SelectField
          id={id("categoryId")}
          label="Category"
          value={values.categoryId}
          onChange={(e) => set("categoryId", e.target.value)}
          error={error("categoryId")}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.hidden ? " (hidden)" : ""}
            </option>
          ))}
        </SelectField>
        <TextField
          id={id("notes")}
          label="Notes"
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          error={error("notes")}
          placeholder="Vanilla chiffon · strawberry · chantilly"
          autoComplete="off"
        />
        <TextAreaField
          id={id("description")}
          label="Description"
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          error={error("description")}
        />
        <TextAreaField
          id={id("ingredients")}
          label="Ingredients & allergens"
          value={values.ingredients}
          onChange={(e) => set("ingredients", e.target.value)}
          error={error("ingredients")}
          hint="Leave this empty to show the placeholder on the Product page."
        />
        <TextField
          id={id("badge")}
          label="Badge"
          value={values.badge}
          onChange={(e) => set("badge", e.target.value)}
          error={error("badge")}
          placeholder="Signature"
          autoComplete="off"
        />
      </Section>

      <Section title="Tags and look">
        <fieldset
          aria-describedby={error("tags") ? id("tags") : undefined}
          className="m-0 flex flex-col gap-3.5 border-0 p-0"
        >
          <legend className="mb-3.5 text-xs font-medium tracking-[0.2em] uppercase">Tags</legend>
          <div className="flex flex-wrap gap-2.5">
            {TAGS.map((tag) => (
              <ChipInput
                key={tag}
                type="checkbox"
                name="tags"
                value={tag}
                checked={values.tags.includes(tag)}
                onChange={(e) =>
                  set("tags", e.target.checked ? [...values.tags, tag] : values.tags.filter((t) => t !== tag))
                }
              >
                {TAG_LABELS[tag]}
              </ChipInput>
            ))}
          </div>
          <FieldError id={id("tags")}>{error("tags")}</FieldError>
        </fieldset>

        <fieldset
          aria-describedby={error("tint") ? id("tint") : undefined}
          className="m-0 flex flex-col gap-3.5 border-0 p-0"
        >
          <legend className="mb-3.5 text-xs font-medium tracking-[0.2em] uppercase">Tint</legend>
          <div className="flex flex-wrap gap-2.5">
            {(Object.keys(TINTS) as TintKey[]).map((tint) => (
              <ChipInput
                key={tint}
                type="radio"
                name="tint"
                value={tint}
                swatch={tintColor(tint)}
                checked={values.tint === tint}
                onChange={() => set("tint", tint)}
              >
                {TINT_LABELS[tint]}
              </ChipInput>
            ))}
          </div>
          <FieldError id={id("tint")}>{error("tint")}</FieldError>
        </fieldset>

        <SwitchField
          label="Allows a Message"
          checked={values.allowsMessage}
          onChange={(e) => set("allowsMessage", e.target.checked)}
        />
      </Section>

      <Section
        title="Photos"
        description={`${PHOTO_RULES} Photos are saved as soon as you change them.`}
      >
        <ProductPhotos
          productId={productId}
          productName={values.name}
          tint={tintColor(values.tint)}
          photos={photos}
          onChange={(next) => {
            setPhotos(next);
            setStatusRefused(false);
          }}
        />
      </Section>

      <Section title="Address">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-[0.2em] uppercase">Slug</p>
          <p className="text-[17px] font-light break-all">
            {origin}/shop/{slug}
          </p>
          <p className="text-[13px] font-light text-muted">
            The address never changes, even when the Product is renamed.
          </p>
        </div>
      </Section>

      <Section title="Sizes" description="The first Size is the one customers see selected.">
        <div aria-describedby={error("sizes") ? id("sizes") : undefined} className="flex flex-col gap-5">
          {values.sizes.map((size, i) => (
            <fieldset key={size.key} className="m-0 flex flex-col gap-6 border border-line p-5">
              <legend className="px-2 text-xs font-medium tracking-[0.2em] uppercase">Size {i + 1}</legend>
              <div className="grid gap-6 sm:grid-cols-2">
                <TextField
                  id={id(`sizes.${i}.label`)}
                  label="Label"
                  value={size.label}
                  onChange={(e) => updateSize(i, { label: e.target.value })}
                  error={error(`sizes.${i}.label`)}
                  placeholder="8″"
                  autoComplete="off"
                />
                <TextField
                  id={id(`sizes.${i}.detail`)}
                  label="Detail"
                  value={size.detail}
                  onChange={(e) => updateSize(i, { detail: e.target.value })}
                  error={error(`sizes.${i}.detail`)}
                  placeholder="Serves 10–12"
                  autoComplete="off"
                />
                <TextField
                  id={id(`sizes.${i}.price`)}
                  label="Price ($)"
                  inputMode="decimal"
                  value={size.price}
                  onChange={(e) => updateSize(i, { price: e.target.value })}
                  error={error(`sizes.${i}.price`)}
                  placeholder="48.00"
                  autoComplete="off"
                />
                <CheckboxField
                  label="Sample price"
                  checked={size.isSample}
                  onChange={(e) => updateSize(i, { isSample: e.target.checked })}
                />
              </div>
              <RowButtons
                name={`Size ${i + 1}`}
                canMoveUp={i > 0}
                canMoveDown={i < values.sizes.length - 1}
                onUp={() => change((v) => ({ ...v, sizes: moveItem(v.sizes, i, i - 1) }))}
                onDown={() => change((v) => ({ ...v, sizes: moveItem(v.sizes, i, i + 1) }))}
                onRemove={() => change((v) => ({ ...v, sizes: v.sizes.filter((_, n) => n !== i) }))}
              />
            </fieldset>
          ))}
        </div>
        <FieldError id={id("sizes")}>{error("sizes")}</FieldError>
        <Button
          variant="outline"
          className="self-start"
          onClick={() =>
            change((v) => ({
              ...v,
              sizes: [...v.sizes, { key: newKey(), id: null, label: "", detail: "", price: "", isSample: false }],
            }))
          }
        >
          Add a Size
        </Button>
      </Section>

      <Section
        title="Choice groups"
        description="Each group is a pick-one choice for the customer, such as a Sponge. It never changes the price."
      >
        <div aria-describedby={error("groups") ? id("groups") : undefined} className="flex flex-col gap-5">
          {values.groups.map((group, g) => (
            <fieldset key={group.key} className="m-0 flex flex-col gap-6 border border-line p-5">
              <legend className="px-2 text-xs font-medium tracking-[0.2em] uppercase">Choice group {g + 1}</legend>
              <TextField
                id={id(`groups.${g}.name`)}
                label="Group name"
                value={group.name}
                onChange={(e) => updateGroup(g, { name: e.target.value })}
                error={error(`groups.${g}.name`)}
                placeholder="Sponge"
                autoComplete="off"
              />

              <div className="flex flex-col gap-5">
                {group.options.map((option, o) => (
                  <div
                    key={option.key}
                    role="group"
                    aria-label={`Choice group ${g + 1} Option ${o + 1}`}
                    className="flex flex-col gap-3 border-t border-line pt-5"
                  >
                    <TextField
                      id={id(`groups.${g}.options.${o}.name`)}
                      label={`Option ${o + 1}`}
                      value={option.name}
                      onChange={(e) => updateOption(g, o, { name: e.target.value })}
                      error={error(`groups.${g}.options.${o}.name`)}
                      autoComplete="off"
                    />
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-light">
                      <input
                        type="radio"
                        name={`default-${group.key}`}
                        checked={option.isDefault}
                        onChange={() => updateGroup(g, { options: withDefaultOption(group.options, o) })}
                        className="size-5 flex-none cursor-pointer accent-ink"
                      />
                      Default
                    </label>
                    <RowButtons
                      name={`Choice group ${g + 1} Option ${o + 1}`}
                      canMoveUp={o > 0}
                      canMoveDown={o < group.options.length - 1}
                      onUp={() => updateGroup(g, { options: moveItem(group.options, o, o - 1) })}
                      onDown={() => updateGroup(g, { options: moveItem(group.options, o, o + 1) })}
                      onRemove={() => updateGroup(g, { options: removeOptionAt(group.options, o) })}
                    />
                  </div>
                ))}
              </div>
              <FieldError id={id(`groups.${g}.options`)}>{error(`groups.${g}.options`)}</FieldError>
              <Button
                variant="outline"
                className="self-start"
                onClick={() => updateGroup(g, { options: [...group.options, newOption(group.options.length === 0)] })}
              >
                Add an Option to Choice group {g + 1}
              </Button>

              <div className="border-t border-line pt-5">
                <RowButtons
                  name={`Choice group ${g + 1}`}
                  canMoveUp={g > 0}
                  canMoveDown={g < values.groups.length - 1}
                  onUp={() => change((v) => ({ ...v, groups: moveItem(v.groups, g, g - 1) }))}
                  onDown={() => change((v) => ({ ...v, groups: moveItem(v.groups, g, g + 1) }))}
                  onRemove={() => change((v) => ({ ...v, groups: v.groups.filter((_, n) => n !== g) }))}
                />
              </div>
            </fieldset>
          ))}
        </div>
        <FieldError id={id("groups")}>{error("groups")}</FieldError>
        <Button
          variant="outline"
          className="self-start"
          onClick={() =>
            change((v) => ({
              ...v,
              groups: [...v.groups, { key: newKey(), id: null, name: "", options: [newOption(true), newOption()] }],
            }))
          }
        >
          Add a Choice group
        </Button>
      </Section>

    </form>
      </div>
    </AdminColumns>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <Eyebrow line>{title}</Eyebrow>
        {description && <p className="text-[15px] font-light text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Move up, move down and remove for one row, each named after the row for screen readers. */
function RowButtons({
  name,
  canMoveUp,
  canMoveDown,
  onUp,
  onDown,
  onRemove,
}: {
  name: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  const button =
    "h-11 min-w-11 cursor-pointer text-[13px] font-medium tracking-[0.16em] uppercase transition-colors enabled:hover:text-rose disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60";
  return (
    <div className="flex flex-wrap items-center gap-x-5">
      <button type="button" className={button} disabled={!canMoveUp} aria-label={`Move ${name} up`} onClick={onUp}>
        Up
      </button>
      <button type="button" className={button} disabled={!canMoveDown} aria-label={`Move ${name} down`} onClick={onDown}>
        Down
      </button>
      <button type="button" className={button} aria-label={`Remove ${name}`} onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}
