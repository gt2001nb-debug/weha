// Guest list dates and the party summary shown on the guest and staff print pages.
// (The guest list form itself comes in a later step; links are made at booking time.)
import type { bookings } from "../db/schema";
import type { Store } from "../store";
import type { BookingDetails } from "./types";
import { addDays, longDate, ymd } from "./time";
import { slotRange } from "./slots";
import { slotLabel, pkgName } from "./emails";

type Row = typeof bookings.$inferSelect;
const md = (ds: string) => `${Number(ds.slice(5, 7))}/${Number(ds.slice(8, 10))}`;

export function guestDates(store: Store, row: Row) {
  const s = store.settings, tz = s.timeZone, r = slotRange(s, row.partyDate, row.slotStart);
  const close = new Date(r.start.getTime() - 48 * 3600_000);
  const hm = close.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).replace(":00", "");
  return {
    letter: md(addDays(row.partyDate, -14)), due: md(addDays(row.partyDate, -7)),
    closes: `${md(ymd(close, tz))} ${hm}`, closesAt: close.getTime(),
  };
}

export function partySummary(store: Store, row: Row, staff: boolean) {
  const s = store.settings, d = row.details as BookingDetails;
  const base = {
    code: row.bookingCode, child: d.child_name, age: d.child_age,
    when: `${longDate(row.partyDate)}, ${slotLabel(s, row.slotStart)}`,
    store: s.contact.displayName, phone: s.contact.phone, email: s.contact.email,
    ...guestDates(store, row), test: !!d.test,
  };
  if (!staff) return base;
  return {
    ...base, status: row.status, pkg: pkgName(s, row.packageCode), theme: d.theme ?? "",
    kids: d.approx_children || String(row.kids), addKids: Number(d.additional_kids) || 0, addAdults: Number(d.additional_adults) || 0,
    parent: d.parent_name, parentPhone: d.best_number, parentEmail: d.email,
  };
}
