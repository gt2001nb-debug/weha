import { sqliteTable, text, integer, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import type { StoreSettings } from "../settings";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => integer(name, { mode: "timestamp" });
const now = () => new Date();

// One row per store. Everything that differs between stores lives in `settings`
// (validated by StoreSettings in ../settings.ts). No store values in code.
export const stores = sqliteTable("stores", {
  id: id(),
  slug: text("slug").notNull().unique(), // e.g. "weha"
  name: text("name").notNull(),
  settings: text("settings", { mode: "json" }).$type<StoreSettings>().notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(now),
  updatedAt: ts("updated_at").notNull().$defaultFn(now),
});

// Which web addresses serve which store (westhartford.angellandstc.com -> weha).
export const storeHosts = sqliteTable("store_hosts", {
  hostname: text("hostname").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
});

// Party theme pictures (copied from the store's Drive folder into object storage).
export const themePhotos = sqliteTable(
  "theme_photos",
  {
    id: id(),
    storeId: text("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    sourceId: text("source_id").notNull(), // Drive file id
    sourceModified: text("source_modified").notNull(),
    title: text("title").notNull(),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    width: integer("width"),
    height: integer("height"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    updatedAt: ts("updated_at").notNull().$defaultFn(now),
  },
  (t) => [uniqueIndex("theme_photos_store_source").on(t.storeId, t.sourceId)],
);

// Bookings (filled by the later booking steps; created now so the schema is complete).
export const bookings = sqliteTable(
  "bookings",
  {
    id: id(),
    storeId: text("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    bookingCode: text("booking_code").notNull(), // e.g. 2631714-ALWH-EM1
    status: text("status").notNull(), // awaiting_payment | pending | confirmed | cancelled
    source: text("source").notNull(), // online_card | in_store_cash | in_store_zelle | imported
    partyDate: text("party_date").notNull(), // YYYY-MM-DD
    slotStart: text("slot_start").notNull(), // "10:00"
    packageCode: text("package_code").notNull(),
    childName: text("child_name").notNull(),
    childAge: integer("child_age"),
    kids: integer("kids").notNull(),
    adults: integer("adults"),
    parentName: text("parent_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    details: text("details", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
    calendarEventId: text("calendar_event_id"),
    createdAt: ts("created_at").notNull().$defaultFn(now),
    updatedAt: ts("updated_at").notNull().$defaultFn(now),
  },
  (t) => [
    uniqueIndex("bookings_store_code").on(t.storeId, t.bookingCode),
    index("bookings_store_date").on(t.storeId, t.partyDate),
  ],
);

// Job log (portable replacement for Apps Script trigger history).
export const jobRuns = sqliteTable("job_runs", {
  id: id(),
  storeId: text("store_id").references(() => stores.id, { onDelete: "cascade" }),
  job: text("job").notNull(),
  status: text("status").notNull(), // ok | error
  detail: text("detail", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
  startedAt: ts("started_at").notNull().$defaultFn(now),
  finishedAt: ts("finished_at"),
});

// Membership pass activity. Who has paid is never stored here: Stripe is asked each
// time. kind = "scan" (a check-in at the desk) or "mail" (pass e-mail sent, once per pass).
export const passEvents = sqliteTable("pass_events", {
  id: id(),
  storeId: text("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  subscriptionId: text("subscription_id").notNull(),
  kind: text("kind").notNull(),
  day: text("day").notNull(), // YYYY-MM-DD, store time zone
  result: text("result"), // scan: active | ending | past_due
  staff: text("staff"), // signed-in staff account
  createdAt: ts("created_at").notNull().$defaultFn(now),
}, (t) => [index("pass_events_sub_day").on(t.storeId, t.subscriptionId, t.day)]);

// Per-store connections to outside accounts (e.g. the Google refresh token for weha@),
// saved by the app itself after the owner clicks "Allow", so nobody copies tokens by hand.
export const storeConnections = sqliteTable("store_connections", {
  storeId: text("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(), // "google"
  account: text("account"), // e.g. weha@angellandstc.com
  scopes: text("scopes"),
  refreshToken: text("refresh_token").notNull(),
  updatedAt: ts("updated_at").notNull().$defaultFn(now),
}, (t) => [uniqueIndex("store_connections_store_provider").on(t.storeId, t.provider)]);

// The original calendar description of an event, saved once before the app first
// re-draws it (so the old text can be put back if needed).
export const evdescBackup = sqliteTable("evdesc_backup", {
  eventId: text("event_id").notNull(),
  calendarId: text("calendar_id").notNull(),
  storeId: text("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  bookingCode: text("booking_code"),
  original: text("original").notNull(),
  savedAt: ts("saved_at").notNull().$defaultFn(now),
}, (t) => [uniqueIndex("evdesc_backup_event").on(t.calendarId, t.eventId)]);

// The day each PROGRESS step happened for a calendar event (stage = letter |
// submitted | confirmed), so the date shown in the event never changes or gets
// lost once it is known. Filled by the hourly progress job (and a one-off backfill).
export const progressDates = sqliteTable("progress_dates", {
  calendarId: text("calendar_id").notNull(),
  eventId: text("event_id").notNull(),
  stage: text("stage").notNull(),
  day: text("day").notNull(), // YYYY-MM-DD, store time zone
  source: text("source").notNull(), // gmail | sheet | seen | text
  savedAt: ts("saved_at").notNull().$defaultFn(now),
}, (t) => [uniqueIndex("progress_dates_event_stage").on(t.calendarId, t.eventId, t.stage)]);
