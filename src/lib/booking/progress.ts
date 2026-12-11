// Dates on every PROGRESS step of a party's calendar event (Tom 2026-12-11):
//   ✓ 11/28 Added to the calendar by staff
//   ✓ 11/28 Confirmed (typed on the calendar)
//   ✓ 12/5 Guest list letter sent
//   ✓ 12/7 Guest list submitted
//   ○ Party day 12/19
// A step not done yet keeps its open circle and no date.
//
// Where each date comes from (first one found wins, and it is saved in
// progress_dates so later runs never change it):
// - letter sent: saved row (backfill from weha@ Sent mail) > date already in the text >
//   the night the calendar turned orange (the color job runs ~12:45 AM ET for mail
//   sent the day before, so the day before that run; only if the job saw it not sent
//   before). Unknown -> no date.
// - submitted: saved row > date in the text > SubmittedAt in the Guest List sheet
//   ("Parties" tab) > the hour this job first sees it, if it saw the list still open before
//   (yellow is set at once on submit). Unknown -> no date, never a guess.
// - typed confirmation: the day the event was added (staff typed it as booked).
// - Confirmed by <name> on old Apps Script bookings: saved row only, else no date.
import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { bookings, progressDates } from "../db/schema";
import type { Store } from "../store";
import { googleAccessToken } from "../google/auth";
import { listEvents, patchEvent, isAllDay } from "../google/calendar";
import { findSpreadsheets, readTab, cellDay } from "../google/sheets";
import { addDays, ymd, zoned } from "./time";
import type { BookingDetails } from "./types";
import { refreshSafe } from "./evdesc";

import { md, guestState, letterLine, submittedLine, lineDay } from "./progress-lines";

const SUBMITTED_NOTE = /GUEST LIST SUBMITTED - STAFF PRINT/; // note the Apps Script adds on submit
// "open" = the job has seen this event with the guest list not submitted yet, so a
// change it sees later really happened since then (safe to date it "today").
type Stage = "letter" | "submitted" | "confirmed" | "open";

type SheetRow = { status: string; day?: string };
/** Guest List sheet, "Parties" tab: calendar event id -> status + submitted day. */
async function loadParties(token: string): Promise<Map<string, SheetRow> | null> {
  for (const f of await findSpreadsheets(token, "Guest")) {
    const rows = await readTab(token, f.id, "Parties").catch(() => null);
    if (!rows?.length) continue;
    const h = rows[0].map((x) => x.trim().toLowerCase());
    const iE = h.indexOf("eventid"), iS = h.indexOf("status"), iT = h.indexOf("submittedat");
    if (iE < 0 || iS < 0 || iT < 0) continue;
    const map = new Map<string, SheetRow>();
    for (const r of rows.slice(1)) {
      const id = (r[iE] ?? "").replace(/@google\.com$/, "").trim();
      if (id) map.set(id, { status: (r[iS] ?? "").trim(), day: cellDay(r[iT] ?? "") });
    }
    return map;
  }
  return null;
}

/** Which PROGRESS lines the event has (index into the <br> parts) and what they say. */
function findLines(parts: string[]) {
  const p = parts.findIndex((x) => /^<b>PROGRESS<\/b>$/.test(x.trim()));
  const out: { added?: number; typed?: number; confirmedBy?: number; letter?: number; submitted?: number; party?: number } = {};
  if (p < 0) return null;
  for (let i = p + 1; i < parts.length && parts[i].trim(); i++) {
    const t = parts[i];
    if (/Added to the calendar by staff|Booked (in store|online)/.test(t) && out.added === undefined) out.added = i;
    else if (/Confirmed \(typed on the calendar\)/.test(t)) out.typed = i;
    else if (/^✓ (\d{1,2}\/\d{1,2} )?Confirmed( by .*)?$/.test(t)) out.confirmedBy = i;
    else if (/Guest list letter/.test(t)) out.letter = i;
    else if (/Guest list (not )?submitted/.test(t)) out.submitted = i;
    else if (/Party day/.test(t)) out.party = i;
  }
  return out;
}

/**
 * Hourly: keep the PROGRESS steps (with dates) current on party events of the next
 * month and the last few days. Old events (converted to the new layout) are edited
 * line by line; events of bookings made by this app are re-drawn from the database.
 */
export async function tickProgress(db: Db, store: Store, origin: string, linksFor: (o: string, c: string) => Promise<Parameters<typeof refreshSafe>[3]>, now = new Date(), limit = 15) {
  const s = store.settings, tz = s.timeZone, today = ymd(now, tz), cal = s.booking.calendarId;
  const token = await googleAccessToken(db, store.id);
  const evs = await listEvents(token, cal, zoned(addDays(today, -3), "00:00", tz), zoned(addDays(today, 32), "00:00", tz));
  const ours = new Map((await db.select().from(bookings).where(eq(bookings.storeId, store.id)))
    .filter((r) => r.calendarEventId).map((r) => [r.calendarEventId!, r]));
  const saved = new Map((await db.select().from(progressDates).where(eq(progressDates.calendarId, cal)))
    .map((r) => [`${r.eventId}|${r.stage}`, r.day]));
  const save = async (eventId: string, stage: Stage, day: string, source: string) => {
    if (saved.has(`${eventId}|${stage}`)) return;
    saved.set(`${eventId}|${stage}`, day);
    await db.insert(progressDates).values({ calendarId: cal, eventId, stage, day, source }).onConflictDoNothing();
  };
  let sheet: Map<string, SheetRow> | null | undefined;
  const sheetRow = async (id: string) => {
    if (sheet === undefined) sheet = await loadParties(token).catch(() => null);
    return sheet?.get(id);
  };
  // Letter turned orange by tonight's color job -> mail was sent the day before that run.
  const letterSeenDay = addDays(ymd(new Date(now.getTime() - 3600_000), tz), -1);

  let changed = 0, pending = 0, sheetUsed = false;
  for (const ev of evs) {
    const desc = ev.description ?? "";
    if (isAllDay(ev) || /PENDING/i.test(ev.summary ?? "") || !desc.includes("<b>PROGRESS</b>")) continue;
    const parts = desc.split("<br>");
    const L = findLines(parts);
    if (!L || L.letter === undefined || L.submitted === undefined) continue; // declined etc.
    const start = new Date(ev.start.dateTime!), end = new Date(ev.end.dateTime ?? ev.start.dateTime!);
    const g = guestState(start, tz, now), color = ev.colorId ?? "";
    const curLetter = parts[L.letter], curSub = parts[L.submitted];
    const wasSent = curLetter.startsWith("✓"), wasSub = curSub.startsWith("✓");
    const watched = saved.has(`${ev.id}|open`);

    // ---- submitted? ----
    const noted = SUBMITTED_NOTE.test(desc);
    let submitted = color === "5" || noted || wasSub;
    let subDay = saved.get(`${ev.id}|submitted`) ?? lineDay(curSub, g.partyDay);
    if (submitted && !subDay) {
      const r = await sheetRow(ev.id); sheetUsed = true;
      if (r?.status === "Submitted" && r.day) { subDay = r.day; await save(ev.id, "submitted", r.day, "sheet"); }
      else if (r && r.status !== "Submitted" && color !== "5" && !noted) submitted = false; // reactivated
      else if (!wasSub && watched) { subDay = today; await save(ev.id, "submitted", today, "seen"); }
    } else if (submitted && subDay) await save(ev.id, "submitted", subDay, "text");

    // ---- letter sent? ----
    const sent = submitted || wasSent || color === "6" || color === "5";
    let letterDay = saved.get(`${ev.id}|letter`) ?? lineDay(curLetter, g.partyDay);
    if (sent && !letterDay && !wasSent && watched && color === "6") { letterDay = letterSeenDay; await save(ev.id, "letter", letterDay, "seen"); }
    else if (sent && letterDay) await save(ev.id, "letter", letterDay, "text");

    if (!submitted && !watched) await save(ev.id, "open", today, "seen");

    const row = ours.get(ev.id);
    if (row) {
      // Booking made by this app: keep the dates in its record and re-draw from there.
      const d = row.details as BookingDetails;
      if (d.test) continue;
      const want = { letter_sent: sent, letter_sent_on: sent ? letterDay : undefined, guest_submitted: submitted, submitted_on: submitted ? subDay : undefined };
      if (d.letter_sent === want.letter_sent && d.letter_sent_on === want.letter_sent_on && d.guest_submitted === want.guest_submitted && d.submitted_on === want.submitted_on) continue;
      if (changed >= limit) { pending++; continue; }
      Object.assign(d, want);
      await db.update(bookings).set({ details: d, updatedAt: new Date() }).where(eq(bookings.id, row.id));
      await refreshSafe(db, store, { ...row, details: d }, await linksFor(origin, row.bookingCode), { token, calendarId: cal }, ev);
      changed++;
      continue;
    }

    // Old event in the new layout: change only the PROGRESS lines.
    const next = [...parts];
    const madeDay = L.added !== undefined ? lineDay(parts[L.added], g.partyDay) : undefined;
    if (L.typed !== undefined && madeDay) next[L.typed] = `✓ ${md(madeDay)} Confirmed (typed on the calendar)`;
    if (L.confirmedBy !== undefined) {
      const cd = saved.get(`${ev.id}|confirmed`);
      if (cd) next[L.confirmedBy] = parts[L.confirmedBy].replace(/^✓ (\d{1,2}\/\d{1,2} )?Confirmed/, `✓ ${md(cd)} Confirmed`);
    }
    next[L.letter] = letterLine(sent, letterDay, g);
    next[L.submitted] = submittedLine(submitted, subDay, g);
    if (L.party !== undefined && end.getTime() <= now.getTime()) next[L.party] = `✓ ${md(g.partyDay)} Party day`;
    const after = next.join("<br>");
    if (after === desc) continue;
    if (changed >= limit) { pending++; continue; }
    try { await patchEvent(token, cal, ev.id, { description: after }); changed++; } catch { pending++; }
  }
  return { checked: evs.length, changed, remaining: pending, sheet: sheetUsed ? (sheet ? "read" : "not found") : "not needed" };
}

export { findLines };
