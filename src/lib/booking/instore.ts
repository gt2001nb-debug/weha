// In-store booking (front-desk iPad): deposit paid at the desk in cash or by Zelle.
// Port of the Apps Script "WeHa Reservation Form Receiver" staff page (v44):
// the party goes on the calendar CONFIRMED at once (green = cash, purple = Zelle),
// the parent gets the form + quote, the store gets a link to the booking files.
// Steps: start (checks, Booking ID, row) -> browser uploads PDFs, receipt, extra
// documents -> finish (calendar event + e-mails).
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { bookings, jobRuns } from "../db/schema";
import type { Store } from "../store";
import { bookingAccount } from "./account";
import { insertEvent, type CalEvent } from "../google/calendar";
import { sendMail, type Attachment } from "../google/gmail";
import { putObject, getObject } from "../storage";
import { BookingForm, type BookingDetails } from "./types";
import { slotRange, slotUsed, uniqueBookingId, bookingWindow } from "./slots";
import { money } from "./quote";
import { esc, slotLabel, pkgName, partyWhen, summaryRows } from "./emails";
import { ymd } from "./time";
import { linkKey, linksFor, calTitle, ensureGuestLinks } from "./card";
import { renderBooking } from "./evdesc";

type Row = typeof bookings.$inferSelect;
const bad = (msg: string, code = "bad") => Object.assign(new Error(msg), { code });

export const Payment = z.object({
  method: z.enum(["cash", "zelle"]),
  amount: z.coerce.number().min(1).max(5000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  by: z.string().trim().min(1).max(60),
});
export const COLOR = { cash: "10", zelle: "3" } as const;
const MAX_EXTRA = 5;

const usDay = (ds: string) => `${ds.slice(5, 7)}/${ds.slice(8, 10)}/${ds.slice(0, 4)}`;

// ---------- 1. Start ----------
export async function startInStore(db: Db, store: Store, input: { form: unknown; pay: unknown }, staff: string) {
  const f = BookingForm.parse(input.form), pay = Payment.parse(input.pay);
  const s = store.settings, b = s.booking;
  if (!b.slots.includes(f.party_time)) throw bad("bad slot", "bad_slot");
  if (!b.packages.some((p) => p.code === f.package)) throw bad("bad package");
  if (f.initials.length !== b.policies.length) throw bad("initials missing");
  const w = bookingWindow(s, true);
  if (f.party_date < w.first || f.party_date > w.last) throw bad("date out of range", "bad_date");
  const acct = await bookingAccount(db, store);
  if ((await slotUsed(s, acct.token, acct.calendarId, f.party_date, f.party_time)) >= b.roomsPerSlot) throw bad("slot full", "slot_full");

  const open = await db.select({ c: bookings.bookingCode }).from(bookings)
    .where(and(eq(bookings.storeId, store.id), inArray(bookings.status, ["awaiting_payment", "instore_open"]), eq(bookings.partyDate, f.party_date)));
  const code = await uniqueBookingId(s, acct.token, acct.calendarId, f.party_date, f.party_time, f.child_name, open.map((r) => r.c));

  const id = crypto.randomUUID(), dir = `${store.slug}/bookings/${id}`;
  const { signature_png, signature2_png, website: _w, ...rest } = f;
  void _w;
  const png = (u: string) => Uint8Array.from(atob(u.split(",")[1]), (c) => c.charCodeAt(0));
  await putObject(`${dir}/signature-form.png`, png(signature_png), "image/png");
  await putObject(`${dir}/signature-deposit.png`, png(signature2_png), "image/png");
  const amountCents = Math.round(pay.amount * 100);
  const details: BookingDetails = {
    ...rest,
    theme: f.theme_later ? "Pick later" : b.packages.find((p) => p.code === f.package)?.code === "basic" ? "" : f.theme,
    cheese_pizza: f.addon_skip ? "0" : f.cheese_pizza,
    pepperoni_pizza: f.addon_skip ? "0" : f.pepperoni_pizza,
    test: acct.test,
    files: { sig1: `${dir}/signature-form.png`, sig2: `${dir}/signature-deposit.png` },
    pay: { method: pay.method, amountCents, date: pay.date, by: pay.by },
    amount_cents: amountCents,
    deposit_notes: `${pay.method === "zelle" ? "Zelle" : "Cash"} ${money(amountCents)} received ${usDay(pay.date)} by ${pay.by}${acct.test ? " - TEST MODE" : ""}`,
    staff_account: staff,
  };
  const kids = Number(f.approx_children) || 10 + (Number(f.additional_kids) || 0);
  await db.insert(bookings).values({
    id, storeId: store.id, bookingCode: code, status: "instore_open", source: pay.method === "zelle" ? "in_store_zelle" : "in_store_cash",
    partyDate: f.party_date, slotStart: f.party_time, packageCode: f.package, childName: f.child_name,
    childAge: Number(f.child_age) || null, kids, adults: Number(f.additional_adults) || 0,
    parentName: f.parent_name, email: f.email, phone: f.best_number, details,
  });
  return { bookingId: code, ref: id, upload: await linkKey("upload", id), test: acct.test };
}

// ---------- 2. Uploads: form/quote PDFs, receipt photo or Zelle screenshot, extra documents ----------
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/heif": "heif", "image/webp": "webp", "image/gif": "gif" };

export async function saveInStoreUpload(db: Db, store: Store, ref: string, key: string, kind: string, type: string, body: ArrayBuffer) {
  if (key !== (await linkKey("upload", ref))) throw bad("bad key");
  const row = (await db.select().from(bookings).where(and(eq(bookings.id, ref), eq(bookings.storeId, store.id))).limit(1))[0];
  if (!row || row.status !== "instore_open") throw bad("not open");
  const ext = TYPES[type.split(";")[0].trim().toLowerCase()];
  if (!ext) throw bad("file type not allowed", "bad_type");
  const isPdf = ext === "pdf";
  if (isPdf && new TextDecoder().decode(new Uint8Array(body, 0, 5)) !== "%PDF-") throw bad("not a pdf", "bad_type");
  if (body.byteLength > (isPdf ? 8_000_000 : 12_000_000)) throw bad("file too big", "too_big");
  const d = row.details as BookingDetails;
  d.files = d.files ?? {};
  let k: string;
  if (kind === "form" || kind === "quote") {
    if (!isPdf) throw bad("not a pdf", "bad_type");
    k = `${store.slug}/bookings/${ref}/${kind}.pdf`;
    d.files[kind] = k;
  } else if (kind === "receipt") {
    k = `${store.slug}/bookings/${ref}/receipt.${ext}`;
    d.files.receipt = k;
  } else if (kind === "extra") {
    const list = d.files.extra ?? [];
    if (list.length >= MAX_EXTRA) throw bad("too many files", "too_many");
    k = `${store.slug}/bookings/${ref}/extra-${list.length + 1}.${ext}`;
    d.files.extra = [...list, k];
  } else throw bad("bad kind");
  await putObject(k, body, type);
  await db.update(bookings).set({ details: d, updatedAt: new Date() }).where(eq(bookings.id, ref));
  return { ok: true };
}

// ---------- 3. Finish: calendar event (confirmed) + e-mails ----------
export async function finishInStore(db: Db, store: Store, ref: string, key: string, origin: string) {
  if (key !== (await linkKey("upload", ref))) throw bad("bad key");
  const row = (await db.select().from(bookings).where(and(eq(bookings.id, ref), eq(bookings.storeId, store.id))).limit(1))[0];
  if (!row) throw bad("not found");
  if (row.status === "confirmed") return { ok: true as const, bookingId: row.bookingCode, already: true };
  if (row.status !== "instore_open") throw bad("not open");
  const claim = await db.update(bookings).set({ status: "finishing", updatedAt: new Date() })
    .where(and(eq(bookings.id, ref), eq(bookings.status, "instore_open"))).returning({ id: bookings.id });
  if (!claim.length) return { ok: true as const, bookingId: row.bookingCode, already: true };

  const s = store.settings, d = row.details as BookingDetails, pay = d.pay!;
  const log: string[] = [];
  try {
    const acct = await bookingAccount(db, store, !!d.test);
    if ((await slotUsed(s, acct.token, acct.calendarId, row.partyDate, row.slotStart)) >= s.booking.roomsPerSlot) {
      await db.update(bookings).set({ status: "instore_open", updatedAt: new Date() }).where(eq(bookings.id, ref));
      throw bad("slot full", "slot_full");
    }
    d.paid_at = ymd(new Date(), s.timeZone);
    (d as BookingDetails & { layout?: number }).layout = 4;
    await ensureGuestLinks(d, origin, row.bookingCode);
    const links = await linksFor(origin, row.bookingCode);
    const confirmed: Row = { ...row, status: "confirmed", details: d };
    const r = slotRange(s, row.partyDate, row.slotStart);
    const ev = await insertEvent(acct.token, acct.calendarId, {
      summary: `${s.storeCode}: ${d.test ? "TEST " : ""}${calTitle(s, d)}`,
      description: renderBooking(store, confirmed, links), colorId: COLOR[pay.method],
      start: { dateTime: r.start.toISOString(), timeZone: s.timeZone } as CalEvent["start"],
      end: { dateTime: r.end.toISOString(), timeZone: s.timeZone } as CalEvent["end"],
    });
    log.push(`calendar ${ev.id}`);
    await db.update(bookings).set({ status: "confirmed", calendarEventId: ev.id, details: d, updatedAt: new Date() }).where(eq(bookings.id, ref));

    // E-mails (test mode: only to the test mailbox, marked [TEST]).
    const box = acct.mailbox, pre = d.test ? "[TEST] " : "";
    const att: Attachment[] = [];
    for (const [kind, label] of [["form", "Reservation Form"], ["quote", "Quote"]] as const) {
      const k = d.files?.[kind];
      if (!k) continue;
      const res = await getObject(k);
      if (res.ok) att.push({ name: `${label} - ${row.bookingCode} - ${d.child_name}.pdf`, type: "application/pdf", data: new Uint8Array(await res.arrayBuffer()) });
    }
    d.emails = d.emails ?? {};
    const cm = customerBooked(s, d);
    try {
      d.emails.customer = await sendMail(acct.token, {
        from: box, fromName: s.contact.displayName, replyTo: box, to: d.test ? box : d.email,
        subject: pre + cm.subject + (d.test ? ` (would go to ${d.email})` : ""), html: cm.html, attachments: att,
      });
    } catch (e) { log.push(`customer mail: ${e}`); }
    const sm = staffBooked(s, d, links.files);
    try {
      d.emails.staff = await sendMail(acct.token, { from: box, fromName: "WeHa Reservation Form", replyTo: box, to: box, subject: pre + sm.subject, html: sm.html });
    } catch (e) { log.push(`staff mail: ${e}`); }
    d.log = [...(d.log ?? []), ...log];
    await db.update(bookings).set({ details: d, updatedAt: new Date() }).where(eq(bookings.id, ref));
    return { ok: true as const, bookingId: row.bookingCode, mailed: !log.some((l) => /mail:/.test(l)) };
  } catch (e) {
    await db.update(bookings).set({ status: "instore_open", updatedAt: new Date() }).where(and(eq(bookings.id, ref), eq(bookings.status, "finishing")));
    if ((e as { code?: string }).code !== "slot_full")
      await db.insert(jobRuns).values({ storeId: store.id, job: "finish-instore", status: "error", detail: { ref, error: String(e), log }, finishedAt: new Date() });
    throw e;
  }
}

// ---------- E-mails (same wording as the Apps Script cash page) ----------
type S = Store["settings"];
const first = (n: string) => (n || "").trim().split(/\s+/)[0] || "there";
const table = (s: S, d: BookingDetails) => '<table cellpadding="4" style="border-collapse:collapse;font-size:14px">' +
  summaryRows(s, d).map(([k, v]) => `<tr><td style="color:#666">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join("") + "</table>";

export function customerBooked(s: S, d: BookingDetails) {
  const c = s.contact, p = d.pay!, amt = money(p.amountCents).replace(/\.00$/, "");
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    `<p>Hi ${esc(first(d.parent_name))},</p>` +
    `<p>Thank you for reaching out and for submitting your party reservation form for <b>${esc(d.child_name)}</b>'s birthday party on <b>${esc(partyWhen(d))}</b> (${esc(slotLabel(s, d.party_time))}). A copy of your completed form is attached.</p>` +
    `<p style="background:#eef7ee;border:1px solid #9fd19f;padding:10px;border-radius:6px"><b>Your party is booked and confirmed.</b> We received your deposit of ${esc(amt)} ${p.method === "zelle" ? "by Zelle" : "in cash"}. You can send out your invitations.</p>` +
    `<p><b>Your price quote is attached.</b> It shows the estimated balance due on the day of the party (including CT tax, after your ${esc(amt)} deposit).</p>` +
    table(s, d) +
    `<p>If anything above is wrong, just reply to this e-mail or call us at ${esc(c.phone)}.</p>` +
    `<p>${esc(c.displayName)}<br>${esc(c.address)}<br>${esc(c.phone)}</p></div>`;
  return { subject: `Your party is booked: ${d.child_name} - ${partyWhen(d)}`, html };
}

export function staffBooked(s: S, d: BookingDetails, filesUrl: string) {
  const p = d.pay!, kind = p.method === "zelle" ? "ZELLE" : "CASH", n = d.files?.extra?.length ?? 0;
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px">' +
    `<p>New <b>${kind.toLowerCase()}</b> booking entered by staff (${esc(d.deposit_notes)}). It is already on the calendar as <b>confirmed</b> and the customer was told so.</p>` +
    `<p style="font-size:16px"><a href="${esc(filesUrl)}"><b>Open the booking files</b></a> (reservation form, quote, ${p.method === "zelle" ? "Zelle screenshot" : "cash receipt"}, signatures${n ? `, ${n} extra document${n > 1 ? "s" : ""}` : ""})</p>` +
    table(s, d) + "</div>";
  return { subject: `New ${kind} booking (confirmed): ${d.child_name} - ${partyWhen(d)} ${slotLabel(s, d.party_time)} - ${pkgName(s, d.package)}`, html };
}
