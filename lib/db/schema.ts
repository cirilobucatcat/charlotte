import { sql } from "drizzle-orm";
import { boolean, check, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

/*
 * The catalogue. Row Level Security is on for every table and there are no
 * policies, so the public Supabase key reads nothing: all access goes through
 * server-only code connecting with the database owner (see lib/db/client.ts).
 *
 * Tints and Tags are fixed lists in code (lib/catalogue.ts); the columns store
 * their keys.
 */

export const productStatus = pgEnum("product_status", ["available", "sold-out", "hidden"]);

export const categories = pgTable("categories", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  /** Used by the collection filter; falls back to `name`. */
  shortName: text("short_name"),
  position: integer().notNull(),
  hidden: boolean().notNull().default(false),
}).enableRLS();

export const products = pgTable("products", {
  id: uuid().primaryKey().defaultRandom(),
  /** Fixed once created (ADR-0002). */
  slug: text().notNull().unique(),
  name: text().notNull(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "restrict" }),
  notes: text().notNull().default(""),
  description: text().notNull().default(""),
  ingredients: text().notNull().default(""),
  badge: text(),
  tags: text().array().notNull().default(sql`'{}'::text[]`),
  tint: text().notNull(),
  status: productStatus().notNull().default("hidden"),
  allowsMessage: boolean("allows_message").notNull().default(false),
  /** Order within the Category. */
  position: integer().notNull(),
}).enableRLS();

export const sizes = pgTable(
  "sizes",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    label: text().notNull(),
    detail: text().notNull().default(""),
    priceCents: integer("price_cents").notNull(),
    position: integer().notNull(),
    /** True until the price has been confirmed as real. */
    isSamplePrice: boolean("is_sample_price").notNull().default(false),
  },
  (t) => [check("sizes_price_cents_nonnegative", sql`${t.priceCents} >= 0`)],
).enableRLS();

/**
 * A Product's photos, in order: the first is the main image. `path` is the object's path in the
 * public `product-photos` Storage bucket (see lib/photos.ts); `alt` is null until the Admin
 * overrides the default, which is the Product's name.
 */
export const productPhotos = pgTable("product_photos", {
  id: uuid().primaryKey().defaultRandom(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  path: text().notNull().unique(),
  alt: text(),
  position: integer().notNull(),
}).enableRLS();

export const choiceGroups = pgTable("choice_groups", {
  id: uuid().primaryKey().defaultRandom(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  name: text().notNull(),
  position: integer().notNull(),
}).enableRLS();

export const options = pgTable("options", {
  id: uuid().primaryKey().defaultRandom(),
  choiceGroupId: uuid("choice_group_id")
    .notNull()
    .references(() => choiceGroups.id, { onDelete: "cascade" }),
  name: text().notNull(),
  position: integer().notNull(),
  isDefault: boolean("is_default").notNull().default(false),
}).enableRLS();

/**
 * The Admins: addresses approved to sign in to Inventory (ADR-0001). Edited in
 * the Supabase dashboard. Stored trimmed and lower-cased; the check constraint
 * keeps it that way, because sign-in looks addresses up in that form.
 */
export const admins = pgTable(
  "admins",
  {
    email: text().primaryKey(),
  },
  (t) => [check("admins_email_normalised", sql`${t.email} = lower(btrim(${t.email}))`)],
).enableRLS();
