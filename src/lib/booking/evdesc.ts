// Calendar event description for a booking: ONE writer.
// Every time something happens (paid, confirmed, party day...) the whole block is
// re-drawn from the database by refreshEvent(), so it is always tidy and current.
// Layout copied from the Roller Land Stamford design (handoff 2026-12-09):
//   Booking ID / PROGRESS (5 steps) / PARTY / GUEST LIST / FILES / separator.
// Text staff type above the "Booking ID:" line or below the separator is kept.
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { bookings, evdescBackup } from "../db/schema";
import type { Store } from "../store";
import { getEvent, patchEvent, type CalEvent } from "../google/calendar";
import type { BookingDetails } from "./types";
import { quote, money } from "./quote";
import { pkgName, esc } from "./emails";
import { addDays, ymd } from "./time";
import { slotRange } from "./slots";

type Row = typeof bookings.$inferSelect;
export const SEP = "──────────";
const KEEP_NOTE = "(anything staff type below this line is kept)";

const md = (ds: string) => `${Number(ds.slice(5, 7))}/${Number(ds.slice(8, 10))}`;
const a = (url: string, label: string) => `<a href="${esc(url)}">${esc(label)}</a>`;
const hourLabel = (t: Date, tz: string) =>
  t.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).replace(":00", "");

export type Links = { confirm: string; decline: string; files: string; form?: string; quote?: string };

export async function bookingLinks(origin: string, code: string, linkKey: (k: "confirm" | "decline" | "file", c: string) => Promise<string>): Promise<Links> {
  const fk = await linkKey("file", code);
  return {
    confirm: `${origin}/staff/confirm?b=${code}&k=${await linkKey("confirm", code)}`,
    decline: `${origin}/staff/decline?b=${code}&k=${await linkKey("decline", code)}`,
    files: `${origin}/staff/files?b=${code}&k=${fk}`,
    form: `${origin}/api/staff/file?b=${code}&k=${fk}&f=form`,
    quote: `${origin}/api/staff/file?b=${code}&k=${fk}&f=quote`,
  };
}

/** The block we own, as HTML (Google Calendar shows bold labels and short links). */
export function renderBooking(store: Store, row: Row, links: Links, now = new Date()) {
  const s = store.settings, tz = s.timeZone, d = row.details as BookingDetails;
  const r = slotRange(s, row.partyDate, row.slotStart);
  const L: string[] = [];
  L.push(`<b>Booking ID: ${esc(row.bookingCode)}</b>`);
  if (d.test) L.push(d.pay ? "TEST booking (in-store test) - safe to delete" : "TEST booking (Stripe sandbox) - safe to delete");
  L.push("");

  // ---- PROGRESS: always 5 steps ----
  L.push("<b>PROGRESS</b>");
  const paidDay = d.paid_at ?? ymd(row.createdAt, tz);
  const amt = d.amount_cents ? money(d.amount_cents) : "";
  const pay = d.pay;
  if (pay) L.push(`✓ ${md(paidDay)} Booked in store, ${money(pay.amountCents)} ${pay.method === "zelle" ? "Zelle" : "cash"} received by ${esc(pay.by)}`);
  else L.push(row.status === "awaiting_payment" || row.status === "finishing"
    ? "○ Booked online, deposit not paid yet"
    : `✓ ${md(paidDay)} Booked online, ${amt ? amt + " " : ""}card deposit paid`);
  const declined = row.status === "declined";
  if (declined) {
    L.push(`✗ ${esc((d.declined_at ?? "").split(" ")[0].split("/").slice(0, 2).join("/"))} Not available by ${esc(d.declined_by ?? "staff")}`);
  } else if (row.status === "confirmed" && pay) {
    L.push(`✓ ${md(paidDay)} Confirmed in store`);
  } else if (row.status === "confirmed") {
    const cd = (d.confirmed_at ?? "").split(" ")[0].split("/").slice(0, 2).join("/");
    L.push(`✓ ${esc(cd)} Confirmed by ${esc(d.confirmed_by ?? "staff")}`);
  } else if (d.overbooked) {
    L.push(`○ OVERBOOKED: the slot was full when this was paid. Call the customer · ${a(links.decline, "Not available")}`);
  } else {
    L.push(`○ Confirm: ${a(links.confirm, "Confirm")} · ${a(links.decline, "Not available")}`);
  }
  if (!declined) {
    const letter = addDays(row.partyDate, -14), due = addDays(row.partyDate, -7);
    const close = new Date(r.start.getTime() - 48 * 3600_000);
    L.push(`○ Guest list letter (goes out about ${md(letter)})`);
    L.push(`○ Guest list submitted (due ${md(due)}, link closes ${md(ymd(close, tz))} ${hourLabel(close, tz)})`);
    L.push(r.end.getTime() <= now.getTime() ? `✓ ${md(row.partyDate)} Party day` : `○ Party day ${md(row.partyDate)}`);
  }
  L.push("");

  // ---- PARTY ----
  L.push("<b>PARTY</b>");
  const kids = d.approx_children || String(row.kids);
  L.push([`Package: ${esc(pkgName(s, row.packageCode))}`, `about ${esc(kids)} kids`, d.theme ? `Theme: ${esc(d.theme)}` : ""].filter(Boolean).join(" · "));
  const add: string[] = [];
  const n = (v: unknown) => Number(v) || 0;
  if (n(d.additional_kids)) add.push(`${n(d.additional_kids)} additional kids`);
  if (n(d.additional_adults)) add.push(`${n(d.additional_adults)} additional adults`);
  if (!d.addon_skip && n(d.cheese_pizza)) add.push(`${n(d.cheese_pizza)} x cheese pizza`);
  if (!d.addon_skip && n(d.pepperoni_pizza)) add.push(`${n(d.pepperoni_pizza)} x pepperoni pizza`);
  if (add.length) L.push(`Add-ons: ${add.join(" · ")}`);
  const q = quote(s.booking, {
    packageCode: d.package, additionalKids: d.additional_kids, additionalAdults: d.additional_adults,
    cheesePizza: d.addon_skip ? 0 : d.cheese_pizza, pepperoniPizza: d.addon_skip ? 0 : d.pepperoni_pizza,
  });
  L.push(`Est. balance due on party day: ${money(q.balance)}`);
  L.push(`Parent: ${[d.parent_name, d.best_number, d.email].filter(Boolean).map(esc).join(" · ")}`);
  L.push("");

  // ---- GUEST LIST (links arrive when the guest list part is built) ----
  L.push("<b>GUEST LIST</b>");
  L.push(d.guest_link || d.staff_print_link
    ? [d.guest_link ? a(d.guest_link, "Parent's guest list link") : "", d.staff_print_link ? a(d.staff_print_link, "Staff print sheet") + " (staff only)" : ""].filter(Boolean).join(" · ")
    : `Links are added here when the guest list goes out (about ${md(addDays(row.partyDate, -14))})`);
  L.push("");

  // ---- FILES ----
  L.push("<b>FILES</b>");
  const f: string[] = [];
  if (d.files?.form && links.form) f.push(a(links.form, "Reservation form"));
  if (d.files?.quote && links.quote) f.push(a(links.quote, "Price quote"));
  if (d.files?.receipt && links.quote) f.push(a(links.quote.replace(/f=quote$/, "f=receipt"), pay?.method === "zelle" ? "Zelle screenshot" : "Cash receipt"));
  (d.files?.extra ?? []).forEach((_, i) => { if (links.quote) f.push(a(links.quote.replace(/f=quote$/, `f=extra${i + 1}`), `Extra doc ${i + 1}`)); });
  f.push(a(links.files, "All booking files"));
  L.push(f.join(" · "));
  L.push(SEP);
  L.push(KEEP_NOTE);
  return L.join("<br>");
}

/** Split an existing description into staff text above our block and staff notes below the separator. */
export function splitStaffText(desc: string) {
  const html = desc ?? "";
  const i = html.search(/(<b>)?Booking ID:/);
  const above = i > 0 ? html.slice(0, i).replace(/(<br\s*\/?>|\s)+$/i, "") : "";
  const j = html.indexOf(SEP);
  let below = "";
  if (j >= 0) {
    below = html.slice(j + SEP.length).replace(/^(<br\s*\/?>|\s)+/i, "");
    if (below.startsWith(KEEP_NOTE)) below = below.slice(KEEP_NOTE.length).replace(/^(<br\s*\/?>|\s)+/i, "");
  }
  // No separator yet = old-style text made by the app; it is replaced (a backup is saved first).
  return { above, below };
}

export function composeDescription(block: string, above: string, below: string) {
  return [above, block, below].filter((x) => x && x.trim()).join("<br>");
}

/**
 * Re-draw the event description of one booking. Saves the original text once,
 * patches only when something changed. Returns what happened.
 */
export async function refreshEvent(
  db: Db, store: Store, row: Row, links: Links,
  acct: { token: string; calendarId: string }, ev?: CalEvent | null,
) {
  const eventId = row.calendarEventId;
  if (!eventId) return { changed: false, why: "no event" };
  const cur = ev ?? (await getEvent(acct.token, acct.calendarId, eventId));
  const old = cur.description ?? "";
  const { above, below } = splitStaffText(old);
  const next = composeDescription(renderBooking(store, row, links), above, below);
  if (next === old) return { changed: false, why: "same" };
  if (old.trim()) {
    const have = await db.select({ e: evdescBackup.eventId }).from(evdescBackup)
      .where(and(eq(evdescBackup.calendarId, acct.calendarId), eq(evdescBackup.eventId, eventId))).limit(1);
    if (!have.length) {
      await db.insert(evdescBackup).values({ eventId, calendarId: acct.calendarId, storeId: store.id, bookingCode: row.bookingCode, original: old });
    }
  }
  await patchEvent(acct.token, acct.calendarId, eventId, { description: next });
  return { changed: true };
}

/** Same as refreshEvent but never throws, so a calendar hiccup can't break a booking step. */
export async function refreshSafe(...args: Parameters<typeof refreshEvent>) {
  try { return await refreshEvent(...args); } catch (e) { return { changed: false, why: String(e) }; }
}

