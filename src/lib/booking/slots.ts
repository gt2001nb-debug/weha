// Open slots, rooms used and Booking IDs, all read from the store's party calendar
// (same rules as the Apps Script booking page).
import type { StoreSettings } from "../settings";
import { type CalEvent, isAllDay, startMs, endMs, listEvents } from "../google/calendar";
import { zoned, ymd, addDays, addMonths, addMinutes, dayOfYear, nowParts } from "./time";

type S = StoreSettings;
export const CLOSED_RE = /^\s*closed/i;
const titleOf = (e: CalEvent) => e.summary ?? "";

export function slotRange(s: S, ds: string, slot: string) {
  const tz = s.timeZone;
  return { start: zoned(ds, slot, tz), end: zoned(ds, addMinutes(slot, s.booking.partyLengthMinutes), tz) };
}

/** Dates covered by an all-day CLOSED event. */
function closedDays(evs: CalEvent[]) {
  const out = new Set<string>();
  for (const e of evs) {
    if (!isAllDay(e) || !CLOSED_RE.test(titleOf(e))) continue;
    for (let d = e.start.date!; d < e.end.date!; d = addDays(d, 1)) out.add(d);
  }
  return out;
}

/** Rooms in use by timed events overlapping [s, e). A timed CLOSED event fills every room. */
export function roomsUsed(s: S, evs: CalEvent[], from: number, to: number) {
  const t = evs.filter((e) => !isAllDay(e) && startMs(e) < to && endMs(e) > from);
  return t.some((e) => CLOSED_RE.test(titleOf(e))) ? s.booking.roomsPerSlot : t.length;
}

/** Online: more than minDaysAhead days out, up to maxMonthsAhead. Staff (in store): from today, 365 days. */
export function bookingWindow(s: S, staff = false) {
  const today = nowParts(s.timeZone).ds;
  if (staff) return { today, first: today, last: addDays(today, 365) };
  return { today, first: addDays(today, s.booking.minDaysAhead + 1), last: addMonths(today, s.booking.maxMonthsAhead) };
}

export async function availability(s: S, token: string, cal: string, staff = false) {
  const w = bookingWindow(s, staff);
  const evs = await listEvents(token, cal, zoned(w.first, "00:00", s.timeZone), zoned(addDays(w.last, 1), "00:00", s.timeZone));
  const closed = closedDays(evs);
  const days: { date: string; slots: { id: string; open: boolean }[] }[] = [];
  for (let ds = w.first; ds <= w.last; ds = addDays(ds, 1)) {
    if (closed.has(ds)) continue;
    const slots = s.booking.slots.map((id) => {
      const r = slotRange(s, ds, id);
      return { id, open: roomsUsed(s, evs, +r.start, +r.end) < s.booking.roomsPerSlot };
    });
    if (slots.some((x) => x.open)) days.push({ date: ds, slots });
  }
  return { today: w.today, minDate: w.first, maxDate: w.last, days };
}

/** Rooms used in one slot right now (0..rooms). */
export async function slotUsed(s: S, token: string, cal: string, ds: string, slot: string) {
  const day = await listEvents(token, cal, zoned(ds, "00:00", s.timeZone), zoned(addDays(ds, 1), "00:00", s.timeZone));
  if (closedDays(day).has(ds)) return s.booking.roomsPerSlot;
  const r = slotRange(s, ds, slot);
  return roomsUsed(s, day, +r.start, +r.end);
}

/** Booking ID without the duplicate number: CCCC-ZZAAABBX-DD (X = 0, no room named). */
export function bookingBase(s: S, ds: string, slot: string, child: string) {
  const first = child.trim().split(/\s+/)[0] ?? "";
  let nm = first.replace(/[^A-Za-z]/g, "");
  if (nm.length < 2) nm = child.replace(/[^A-Za-z]/g, "");
  nm = (nm.slice(0, 2).toUpperCase() + "XX").slice(0, 2);
  const yy = ds.slice(2, 4), doy = String(dayOfYear(ds)).padStart(3, "0"), hh = slot.slice(0, 2);
  return `${s.storeCode}-${yy}${doy}${hh}0-${nm}`;
}

/** Next free duplicate number, looking at the day's calendar and other IDs already handed out. */
export async function uniqueBookingId(s: S, token: string, cal: string, ds: string, slot: string, child: string, taken: string[] = []) {
  const base = bookingBase(s, ds, slot, child);
  const day = await listEvents(token, cal, zoned(ds, "00:00", s.timeZone), zoned(addDays(ds, 1), "00:00", s.timeZone));
  const re = new RegExp(`${base}(\\d+)(?![\\w])`, "g");
  let max = 0;
  for (const t of [...day.map((e) => e.description ?? ""), ...taken]) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) max = Math.max(max, Number(m[1]));
  }
  return base + (max + 1);
}

export const today = (s: S) => ymd(Date.now(), s.timeZone);
