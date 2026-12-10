// Dry run / convert / undo for old party events (see legacy.ts). Staff-only routes call these.
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { bookings, evdescBackup } from "../db/schema";
import type { Store } from "../store";
import { googleAccessToken } from "../google/auth";
import { listEvents, getEvent, patchEvent, isAllDay, type CalEvent } from "../google/calendar";
import { addDays, zoned, nowParts } from "./time";
import { parseLegacy, renderLegacy } from "./legacy";
import { CLOSED_RE } from "./slots";

export type Which = "live" | "test";
async function account(db: Db, store: Store, which: Which) {
  const s = store.settings;
  if (which === "test") {
    if (!s.booking.test) throw new Error("no test account");
    return { token: await googleAccessToken(db, store.id, "google-test"), cal: s.booking.test.calendarId };
  }
  return { token: await googleAccessToken(db, store.id), cal: s.booking.calendarId };
}

function plan(store: Store, ev: CalEvent, ours: Set<string>) {
  const t = ev.summary ?? "", desc = ev.description ?? "";
  if (isAllDay(ev)) return { status: "skip", why: "all-day" };
  if (CLOSED_RE.test(t) || /^\s*NO PARTY/i.test(t)) return { status: "skip", why: "closed / no party" };
  if (/PENDING/i.test(t)) return { status: "skip", why: "pending (waiting for Confirm)" };
  if (ours.has(ev.id)) return { status: "skip", why: "made by the new app (already new layout)" };
  const L = parseLegacy(desc);
  if (!L) return { status: desc.includes("──────────") ? "done" : "skip", why: desc.includes("──────────") ? "already converted" : "no Booking ID yet" };
  const after = renderLegacy(store, ev, L);
  if (!after) return { status: "skip", why: "pending" };
  return { status: "convert", why: "", after, dropped: L.dropped };
}

export async function dryRun(db: Db, store: Store, which: Which, from?: string, days = 45) {
  const s = store.settings, { token, cal } = await account(db, store, which);
  const start = from ?? nowParts(s.timeZone).ds;
  const evs = await listEvents(token, cal, zoned(start, "00:00", s.timeZone), zoned(addDays(start, days), "00:00", s.timeZone));
  const ours = new Set((await db.select({ e: bookings.calendarEventId }).from(bookings).where(eq(bookings.storeId, store.id))).map((r) => r.e ?? ""));
  return {
    calendar: cal, from: start, days,
    events: evs.map((ev) => ({ id: ev.id, title: ev.summary ?? "", start: ev.start.dateTime ?? ev.start.date ?? "", color: ev.colorId ?? "", before: ev.description ?? "", ...plan(store, ev, ours) })),
  };
}

export async function convert(db: Db, store: Store, which: Which, ids: string[]) {
  const { token, cal } = await account(db, store, which);
  const ours = new Set((await db.select({ e: bookings.calendarEventId }).from(bookings).where(eq(bookings.storeId, store.id))).map((r) => r.e ?? ""));
  const done: string[] = [], skipped: { id: string; why: string }[] = [];
  for (const id of ids.slice(0, 10)) {
    try {
      const ev = await getEvent(token, cal, id);
      const p = plan(store, ev, ours);
      if (p.status !== "convert" || !p.after) { skipped.push({ id, why: p.why || p.status }); continue; }
      const have = await db.select({ e: evdescBackup.eventId }).from(evdescBackup).where(and(eq(evdescBackup.calendarId, cal), eq(evdescBackup.eventId, id))).limit(1);
      if (!have.length) await db.insert(evdescBackup).values({ eventId: id, calendarId: cal, storeId: store.id, bookingCode: parseLegacy(ev.description ?? "")?.bookingId ?? null, original: ev.description ?? "" });
      await patchEvent(token, cal, id, { description: p.after });
      done.push(id);
    } catch (e) { skipped.push({ id, why: String(e).slice(0, 200) }); }
  }
  return { done, skipped };
}

export async function undo(db: Db, store: Store, which: Which, ids?: string[]) {
  const { token, cal } = await account(db, store, which);
  const where = ids?.length
    ? and(eq(evdescBackup.storeId, store.id), eq(evdescBackup.calendarId, cal), inArray(evdescBackup.eventId, ids))
    : and(eq(evdescBackup.storeId, store.id), eq(evdescBackup.calendarId, cal));
  const rows = await db.select().from(evdescBackup).where(where).limit(10);
  const restored: string[] = [], errors: string[] = [];
  for (const r of rows) {
    try {
      await patchEvent(token, cal, r.eventId, { description: r.original });
      await db.delete(evdescBackup).where(and(eq(evdescBackup.calendarId, cal), eq(evdescBackup.eventId, r.eventId)));
      restored.push(r.eventId);
    } catch (e) { errors.push(`${r.eventId}: ${String(e).slice(0, 150)}`); }
  }
  return { restored, errors, more: rows.length === 10 };
}
