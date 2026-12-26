import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { FULFILMENTS, type Fulfilment } from "../bag";
import type { OrderLine } from "../checkout";
import { ORDER_STAGES } from "../order-stages";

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

/*
 * Orders (ADR-0005). An Order exists only once Stripe has confirmed its payment, and keeps its own
 * copy of everything it was bought with: nothing here refers to the catalogue's rows. It holds
 * contact details, so like every table it has Row Level Security on and no policies.
 */
export const fulfilment = pgEnum("fulfilment", FULFILMENTS);
export const orderStage = pgEnum("order_stage", ORDER_STAGES);

export const orders = pgTable(
  "orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** The Order number Customers see. It is guessable, so it opens nothing. */
    number: integer().notNull().generatedAlwaysAsIdentity({ startWith: 1001 }).unique(),
    /** The confirmation page's address: random, and the only way in without signing in. */
    token: text().notNull().unique(),
    stage: orderStage().notNull().default("new"),
    /** A made-up Order: it has no payment in Stripe and the 30-day deletion skips it. */
    isSample: boolean("is_sample").notNull().default(false),
    /** The checkout this was paid through. Unique, so one payment can never make two Orders. */
    checkoutId: uuid("checkout_id").unique(),
    paymentIntentId: text("payment_intent_id").unique(),
    customerName: text("customer_name").notNull(),
    email: text().notNull(),
    phone: text().notNull(),
    fulfilment: fulfilment().notNull(),
    /** For Delivery only. */
    address: text(),
    date: date({ mode: "string" }).notNull(),
    /** The hour the two-hour Time window starts. */
    windowStart: smallint("window_start").notNull(),
    subtotalCents: integer("subtotal_cents").notNull(),
    deliveryFeeCents: integer("delivery_fee_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * Set before Stripe is asked to refund, and cleared if Stripe refuses. While it is set and the
     * Order is not Cancelled, the money may already be back, so it can only be Cancelled.
     */
    refundRequestedAt: timestamp("refund_requested_at", { withTimezone: true }),
  },
  (t) => [
    index("orders_created_at_idx").on(t.createdAt),
    check("orders_paid_or_sample", sql`${t.isSample} or ${t.paymentIntentId} is not null`),
    check("orders_delivery_address", sql`${t.fulfilment} <> 'delivery' or ${t.address} is not null`),
    check("orders_window_start", sql`${t.windowStart} in (10, 12, 14, 16)`),
    check("orders_total", sql`${t.totalCents} = ${t.subtotalCents} + ${t.deliveryFeeCents}`),
  ],
).enableRLS();

export const orderLines = pgTable(
  "order_lines",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    /** Where the line came from. Display only: the Product may since have changed or been hidden. */
    productSlug: text("product_slug").notNull(),
    productName: text("product_name").notNull(),
    sizeLabel: text("size_label").notNull(),
    sizeDetail: text("size_detail").notNull(),
    options: jsonb().$type<OrderLine["options"]>().notNull(),
    message: text().notNull(),
    qty: integer().notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
  },
  (t) => [index("order_lines_order_id_idx").on(t.orderId), check("order_lines_qty", sql`${t.qty} between 1 and 9`)],
).enableRLS();

/** What one payment is for, fixed when the payment is created. */
export type CheckoutSnapshot = {
  customerName: string;
  email: string;
  phone: string;
  fulfilment: Fulfilment;
  address: string | null;
  date: string;
  windowStart: number;
  lines: OrderLine[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
};

/**
 * Checkouts waiting for their payment. Not Orders: one becomes an Order when Stripe says it has been
 * paid, and is removed in the same transaction. Unpaid ones are deleted after a few days.
 */
export const checkouts = pgTable(
  "checkouts",
  {
    id: uuid().primaryKey().defaultRandom(),
    paymentIntentId: text("payment_intent_id").unique(),
    snapshot: jsonb().$type<CheckoutSnapshot>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("checkouts_created_at_idx").on(t.createdAt)],
).enableRLS();
