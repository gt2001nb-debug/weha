import {
  pgTable, uuid, text, timestamp, jsonb, integer, boolean, uniqueIndex, index, date,
} from "drizzle-orm/pg-core";
import type { StoreSettings } from "../settings";

// One row per store. Everything that differs between stores lives in `settings`
// (validated by StoreSettings in ../settings.ts). No store values in code.
export const stores = pgTable("stores", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(), // e.g. "weha"
  name: text("name").notNull(),
  settings: jsonb("settings").$type<StoreSettings>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Which web addresses serve which store (westhartford.angellandstc.com -> weha).
export const storeHosts = pgTable("store_hosts", {
  hostname: text("hostname").primaryKey(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
});

// Party theme pictures (copied from the store's Drive folder into object storage).
export const themePhotos = pgTable(
  "theme_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    sourceId: text("source_id").notNull(), // Drive file id
    sourceModified: text("source_modified").notNull(),
    title: text("title").notNull(),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    width: integer("width"),
    height: integer("height"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("theme_photos_store_source").on(t.storeId, t.sourceId)],
);

// Bookings (filled by the later booking steps; created now so the schema is complete).
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    bookingCode: text("booking_code").notNull(), // e.g. 2631714-ALWH-EM1
    status: text("status").notNull(), // awaiting_payment | pending | confirmed | cancelled
    source: text("source").notNull(), // online_card | in_store_cash | in_store_zelle | imported
    partyDate: date("party_date").notNull(),
    slotStart: text("slot_start").notNull(), // "10:00"
    packageCode: text("package_code").notNull(),
    childName: text("child_name").notNull(),
    childAge: integer("child_age"),
    kids: integer("kids").notNull(),
    adults: integer("adults"),
    parentName: text("parent_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    calendarEventId: text("calendar_event_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bookings_store_code").on(t.storeId, t.bookingCode),
    index("bookings_store_date").on(t.storeId, t.partyDate),
  ],
);

// Simple job log/queue kept in Postgres (portable replacement for Apps Script triggers).
export const jobRuns = pgTable("job_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "cascade" }),
  job: text("job").notNull(),
  status: text("status").notNull(), // ok | error
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});
