// Online card booking: pay first (Stripe Checkout), then the party goes on the
// calendar as PENDING and staff confirm or decline it from the weha@ e-mail.
import { and, eq, lt, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { bookings, jobRuns } from "../db/schema";
import type { Store } from "../store";
import { bookingAccount } from "./account";
import { insertEvent, getEvent, patchEvent, deleteEvent, listEvents, type CalEvent } from "../google/calendar";
import { sendMail, type Attachment } from "../google/gmail";
import { stripe, type CheckoutSession } from "../stripe";
import { putObject, getObject } from "../storage";
import { sign } from "../auth/admin";
import { BookingForm, type BookingDetails } from "./types";
import { slotRange, slotUsed, uniqueBookingId, bookingWindow } from "./slots";
import { cardTotalCents, money } from "./quote";
import { customerPending, staffNew, confirmText, declineText, slotLabel, pkgName, partyWhen } from "./emails";
import { zoned, addDays, longDate, ymd } from "./time";
import { bookingLinks, renderBooking, refreshSafe } from "./evdesc";

type Row = typeof bookings.$inferSelect;
type SigKind = "confirm" | "decline" | "upload" | "file" | "print";
export const linkKey = async (kind: SigKind, code: string) => (await sign(`${kind}:${code}`)).slice(0, 24);
export const linksFor = (origin: string, code: string) => bookingLinks(origin, code, linkKey);

/** Parent's guest list link + staff print sheet link, made once when the booking is made. */
export async function ensureGuestLinks(d: BookingDetails, origin: string, code: string) {
  if (!d.guest_token) {
    const b = crypto.getRandomValues(new Uint8Array(18));
    d.guest_token = btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
  }
  d.guest_link = `${origin}/guest?t=${d.guest_token}`;
  d.staff_print_link = `${origin}/staff/print?b=${code}&k=${await linkKey("print", code)}`;
  return d;
}

function bad(msg: string, code = "bad") {
  return Object.assign(new Error(msg), { code });
}

export function calTitle(s: Store["settings"], d: BookingDetails) {
  const kids = d.approx_children || String(10 + (Number(d.additional_kids) || 0));
  const prm = /premium/i.test(pkgName(s, d.package)) ? "Prm" : "Bsc";
  return [d.child_name, kids, prm, d.theme].filter(Boolean).join(" ");
}

// ---------- 1. Start: check the form and the slot, save it, open a Stripe Checkout ----------
export async function startCardBooking(db: Db, store: Store, input: unknown, origin: string) {
  const f = BookingForm.parse(input);
  if (f.website) throw bad("spam");
  const s = store.settings, b = s.booking;
  if (!b.slots.includes(f.party_time)) throw bad("bad slot", "bad_slot");
  if (!b.packages.some((p) => p.code === f.package)) throw bad("bad package");
  if (f.initials.length !== b.policies.length) throw bad("initials missing");
  const w = bookingWindow(s);
  if (f.party_date < w.first) throw bad("too soon", "too_soon");
  if (f.party_date > w.last) throw bad("too far", "too_far");
  const acct = await bookingAccount(db, store);
  const token = acct.token;
  if ((await slotUsed(s, token, acct.calendarId, f.party_date, f.party_time)) >= b.roomsPerSlot) throw bad("slot full", "slot_full");

  // Booking ID now, so the PDFs made in the browser can show it. IDs handed to
  // other unpaid sessions in the last 2 hours count as taken.
  const recent = await db.select({ c: bookings.bookingCode }).from(bookings)
    .where(and(eq(bookings.storeId, store.id), eq(bookings.status, "awaiting_payment"), eq(bookings.partyDate, f.party_date)));
  const code = await uniqueBookingId(s, token, acct.calendarId, f.party_date, f.party_time, f.child_name, recent.map((r) => r.c));

  const test = acct.test;
  const id = crypto.randomUUID();
  const { signature_png, signature2_png, website: _w, ...rest } = f;
  void _w;
  const details: BookingDetails = {
    ...rest,
    theme: f.theme_later ? "Pick later" : b.packages.find((p) => p.code === f.package)?.code === "basic" ? "" : f.theme,
    cheese_pizza: f.addon_skip ? "0" : f.cheese_pizza,
    pepperoni_pizza: f.addon_skip ? "0" : f.pepperoni_pizza,
    test,
    files: {},
  };
  // Signatures are kept as files (small PNGs).
  const png = (u: string) => Uint8Array.from(atob(u.split(",")[1]), (c) => c.charCodeAt(0));
  const dir = `${store.slug}/bookings/${id}`;
  await putObject(`${dir}/signature-form.png`, png(signature_png), "image/png");
  await putObject(`${dir}/signature-deposit.png`, png(signature2_png), "image/png");
  details.files = { sig1: `${dir}/signature-form.png`, sig2: `${dir}/signature-deposit.png` };

  const total = cardTotalCents(b);
  const when = `${partyWhen(details)} ${slotLabel(s, f.party_time)}`;
  const sess = await stripe<CheckoutSession>("POST", "checkout/sessions", {
    mode: "payment",
    "allowed_payment_method_types[0]": "card", // card + Apple Pay + Google Pay (no bank, Klarna or Link)
    client_reference_id: id,
    "metadata[booking_id]": code,
    "metadata[party]": `${when} - ${f.child_name}`,
    customer_email: f.email,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(total),
    "line_items[0][price_data][product_data][name]": `Birthday party deposit - ${s.contact.displayName}`,
    "line_items[0][price_data][product_data][description]":
      `${money(b.depositCents).replace(/\.00$/, "")} non-refundable deposit + ${b.cardFeePercent}% booking fee (avoid it by booking in person and paying cash or Zelle). Party ${when}. Booking is pending until we e-mail your confirmation (within ${b.confirmWithinHours} hours).`,
    "payment_intent_data[description]": `Party deposit ${when} - ${f.child_name} (${code})`,
    expires_at: String(Math.floor(Date.now() / 1000) + 3600),
    success_url: `${origin}/book/paid?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/book`,
  });
  details.stripe_session = sess.id;

  const kids = Number(f.approx_children) || 10 + (Number(f.additional_kids) || 0);
  await db.insert(bookings).values({
    id, storeId: store.id, bookingCode: code, status: "awaiting_payment", source: "online_card",
    partyDate: f.party_date, slotStart: f.party_time, packageCode: f.package, childName: f.child_name,
    childAge: Number(f.child_age) || null, kids, adults: Number(f.additional_adults) || 0,
    parentName: f.parent_name, email: f.email, phone: f.best_number, details,
  });
  return { url: sess.url, bookingId: code, ref: id, upload: await linkKey("upload", id), total, test };
}

// ---------- 2. The browser uploads the filled form PDF and the quote PDF ----------
export async function saveUpload(db: Db, store: Store, ref: string, key: string, kind: string, body: ArrayBuffer) {
  if (key !== (await linkKey("upload", ref))) throw bad("bad key");
  if (kind !== "form" && kind !== "quote") throw bad("bad kind");
  if (body.byteLength > 4_000_000 || new TextDecoder().decode(new Uint8Array(body, 0, 5)) !== "%PDF-") throw bad("not a pdf");
  const row = (await db.select().from(bookings).where(and(eq(bookings.id, ref), eq(bookings.storeId, store.id))).limit(1))[0];
  if (!row || row.status !== "awaiting_payment") throw bad("not open");
  const k = `${store.slug}/bookings/${ref}/${kind}.pdf`;
  await putObject(k, body, "application/pdf");
  const d = row.details as BookingDetails;
  d.files = { ...(d.files ?? {}), [kind]: k };
  await db.update(bookings).set({ details: d, updatedAt: new Date() }).where(eq(bookings.id, ref));
  return { ok: true };
}

// ---------- 3. Paid: calendar event + e-mails. Safe to call many times. ----------
export async function finishCardBooking(db: Db, store: Store, sessionId: string, origin: string) {
  const sess = await stripe<CheckoutSession>("GET", `checkout/sessions/${encodeURIComponent(sessionId)}`);
  const ref = sess.client_reference_id ?? "";
  const row = (await db.select().from(bookings).where(and(eq(bookings.id, ref), eq(bookings.storeId, store.id))).limit(1))[0];
  if (!row) return { ok: false as const, status: "unknown" };
  if (sess.payment_status !== "paid") return { ok: false as const, status: sess.status, row };
  if (row.status !== "awaiting_payment") return { ok: true as const, row };
  // Claim it (only one caller wins).
  const claim = await db.update(bookings).set({ status: "finishing", updatedAt: new Date() })
    .where(and(eq(bookings.id, ref), eq(bookings.status, "awaiting_payment"))).returning({ id: bookings.id });
  if (!claim.length) return { ok: true as const, row };

  const s = store.settings, d = row.details as BookingDetails;
  const log: string[] = [];
  try {
    const acct = await bookingAccount(db, store, !!d.test);
    const token = acct.token;
    d.amount_cents = sess.amount_total;
    d.payment_intent = sess.payment_intent ?? undefined;
    d.deposit_notes = `Card ${money(sess.amount_total)} paid via Stripe (${sess.payment_intent ?? sess.id})${d.test ? " - TEST MODE" : ""}`;
    d.overbooked = (await slotUsed(s, token, acct.calendarId, row.partyDate, row.slotStart)) >= s.booking.roomsPerSlot;

    const r = slotRange(s, row.partyDate, row.slotStart);
    const title = `${s.storeCode}: ${d.test ? "TEST " : ""}${d.overbooked ? "OVERBOOKED " : ""}PENDING ${calTitle(s, d)}`;
    d.paid_at = ymd(new Date(), s.timeZone);
    (d as BookingDetails & { layout?: number }).layout = LAYOUT;
    await ensureGuestLinks(d, origin, row.bookingCode);
    const links = await linksFor(origin, row.bookingCode);
    const files = links.files;
    const desc = renderBooking(store, { ...row, status: "pending", details: d }, links);
    const ev = await insertEvent(token, acct.calendarId, {
      summary: title, description: desc, colorId: "8",
      start: { dateTime: r.start.toISOString(), timeZone: s.timeZone } as CalEvent["start"],
      end: { dateTime: r.end.toISOString(), timeZone: s.timeZone } as CalEvent["end"],
    });
    log.push(`calendar ${ev.id}`);
    await db.update(bookings).set({ status: "pending", calendarEventId: ev.id, details: d, updatedAt: new Date() }).where(eq(bookings.id, ref));

    // E-mails. In Stripe test mode every e-mail goes to the test mailbox only, marked [TEST].
    const store_ = acct.mailbox, pre = d.test ? "[TEST] " : "";
    const att: Attachment[] = [];
    for (const [kind, label] of [["form", "Reservation Form"], ["quote", "Quote"]] as const) {
      const k = d.files?.[kind];
      if (!k) continue;
      const res = await getObject(k);
      if (res.ok) att.push({ name: `${label} - ${row.bookingCode} - ${d.child_name}.pdf`, type: "application/pdf", data: new Uint8Array(await res.arrayBuffer()) });
    }
    const cm = customerPending(s, d, sess.amount_total);
    d.emails = d.emails ?? {};
    try {
      d.emails.customer = await sendMail(token, {
        from: store_, fromName: s.contact.displayName, replyTo: store_, to: d.test ? store_ : d.email,
        subject: pre + cm.subject + (d.test ? ` (would go to ${d.email})` : ""), html: cm.html, attachments: att,
      });
    } catch (e) { log.push(`customer mail: ${e}`); }
    const sm = staffNew(s, d, {
      confirm: `${origin}/staff/confirm?b=${row.bookingCode}&k=${await linkKey("confirm", row.bookingCode)}`,
      decline: `${origin}/staff/decline?b=${row.bookingCode}&k=${await linkKey("decline", row.bookingCode)}`,
      files: [{ label: "Open the reservation form and quote", url: files }],
    });
    try {
      d.emails.staff = await sendMail(token, { from: store_, fromName: "WeHa Reservation Form", replyTo: store_, to: store_, subject: pre + sm.subject, html: sm.html });
    } catch (e) { log.push(`staff mail: ${e}`); }
    d.log = [...(d.log ?? []), ...log];
    await db.update(bookings).set({ details: d, updatedAt: new Date() }).where(eq(bookings.id, ref));
    return { ok: true as const, row: { ...row, status: "pending", details: d } };
  } catch (e) {
    // Let the next call (webhook, return page or hourly sweep) try again.
    await db.update(bookings).set({ status: "awaiting_payment", updatedAt: new Date() }).where(and(eq(bookings.id, ref), eq(bookings.status, "finishing")));
    await db.insert(jobRuns).values({ storeId: store.id, job: "finish-card", status: "error", detail: { ref, error: String(e), log }, finishedAt: new Date() });
    throw e;
  }
}

// ---------- Hourly sweep: finish paid sessions whose customer never came back; expire the rest ----------
export async function sweepCardBookings(db: Db, store: Store, origin: string) {
  const old = new Date(Date.now() - 60_000);
  const rows = await db.select().from(bookings)
    .where(and(eq(bookings.storeId, store.id), eq(bookings.status, "awaiting_payment"), lt(bookings.createdAt, old))).limit(10);
  let finished = 0, expired = 0;
  for (const r of rows) {
    const sid = (r.details as BookingDetails).stripe_session;
    if (!sid) continue;
    try {
      const res = await finishCardBooking(db, store, sid, origin);
      if (res.ok) finished++;
      else if (res.status === "expired") {
        await db.update(bookings).set({ status: "expired", bookingCode: `x-${r.id}`, updatedAt: new Date() }).where(eq(bookings.id, r.id));
        expired++;
      }
    } catch { /* logged in finish */ }
  }
  const drawn = await redrawEvents(db, store, origin);
  return { checked: rows.length, finished, expired, ...drawn, remaining: 0 };
}

const LAYOUT = 5; // bump to re-draw every event once (e.g. after a layout or link change)
/**
 * Keeps calendar descriptions current: draws the new layout on events that still
 * have the old one, and ticks "Party day" once the party is over (runs hourly).
 * Only touches events of bookings made by this app (rows in the bookings table).
 */
export async function redrawEvents(db: Db, store: Store, origin: string, limit = 10) {
  const s = store.settings, today = ymd(new Date(), s.timeZone);
  const rows = await db.select().from(bookings).where(and(eq(bookings.storeId, store.id),
    inArray(bookings.status, ["pending", "confirmed"]), gte(bookings.partyDate, addDays(today, -3)))).limit(200);
  let redrawn = 0;
  for (const r of rows) {
    if (redrawn >= limit) break;
    const d = r.details as BookingDetails & { layout?: number };
    const over = slotRange(s, r.partyDate, r.slotStart).end.getTime() <= Date.now();
    if (d.layout === LAYOUT && (!over || d.day_ticked)) continue;
    const acct = await bookingAccount(db, store, !!d.test);
    await ensureGuestLinks(d, origin, r.bookingCode);
    let ev: CalEvent | null = null;
    if (r.calendarEventId) {
      try {
        ev = await getEvent(acct.token, acct.calendarId, r.calendarEventId);
        const pre = `${s.storeCode}: `;
        if (ev.summary && !ev.summary.startsWith(pre)) ev = await patchEvent(acct.token, acct.calendarId, ev.id, { summary: pre + ev.summary });
      } catch { ev = null; }
    }
    const res = await refreshSafe(db, store, { ...r, details: d }, await linksFor(origin, r.bookingCode), acct, ev);
    if ("why" in res && res.why && res.why !== "same" && res.why !== "no event") continue; // calendar problem: try next hour
    d.layout = LAYOUT;
    if (over) d.day_ticked = true;
    await db.update(bookings).set({ details: d, updatedAt: new Date() }).where(eq(bookings.id, r.id));
    redrawn++;
  }
  return { redrawn };
}

// ---------- Staff: find, confirm, decline ----------
export async function findByGuestToken(db: Db, store: Store, t: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(t)) return undefined;
  return (await db.select().from(bookings).where(and(eq(bookings.storeId, store.id),
    sql`json_extract(${bookings.details}, '$.guest_token') = ${t}`)).limit(1))[0] as Row | undefined;
}

export async function findByCode(db: Db, store: Store, code: string) {
  return (await db.select().from(bookings).where(and(eq(bookings.storeId, store.id), eq(bookings.bookingCode, code))).limit(1))[0] as Row | undefined;
}

async function eventFor(store: Store, token: string, cal: string, row: Row): Promise<CalEvent | null> {
  if (row.calendarEventId) {
    try {
      const ev = await getEvent(token, cal, row.calendarEventId);
      if ((ev as CalEvent & { status?: string }).status !== "cancelled") return ev;
    } catch { /* deleted or moved */ }
  }
  // Fallback: search the days around the party for "Booking ID: <code>".
  const s = store.settings, re = new RegExp(`Booking ID: ${row.bookingCode}(?![A-Za-z0-9])`);
  const evs = await listEvents(token, cal, zoned(addDays(row.partyDate, -2), "00:00", s.timeZone), zoned(addDays(row.partyDate, 3), "00:00", s.timeZone));
  return evs.find((e) => re.test(e.description ?? "")) ?? null;
}

export function eventInfo(store: Store, ev: CalEvent, row: Row) {
  const s = store.settings, d = row.details as BookingDetails, t = ev.summary ?? "";
  const tz = s.timeZone, st = new Date(ev.start.dateTime ?? ""), en = new Date(ev.end.dateTime ?? "");
  const hm = (x: Date) => x.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).replace(" ", "").toLowerCase();
  const desc = ev.description ?? "";
  const em = /E-mail:\s*([^\s<]+@[^\s<]+)/i.exec(desc), pa = /Parent:\s*([^\n<]*)/i.exec(desc);
  const clean = t.replace(/^\s*[A-Z]{3,5}:\s*/, "").replace(/^\s*TEST\s+/i, "").replace(/OVERBOOKED\s+/i, "").replace(/PENDING\s*/i, "").trim();
  return {
    pending: /PENDING/i.test(t), over: /OVERBOOKED/i.test(t), test: /^\s*([A-Z]{3,5}:\s*)?TEST\b/i.test(t), title: t, clean,
    email: d.email || em?.[1] || "", parent: d.parent_name || pa?.[1].trim() || "", child: d.child_name,
    kids: String(row.kids), pkg: pkgName(s, row.packageCode),
    when: `${longDate(ymd(st, tz))}, ${hm(st)} - ${hm(en)}`,
    date: ymd(st, tz),
  };
}

export async function staffView(db: Db, store: Store, code: string, k: string, kind: "confirm" | "decline") {
  if (k !== (await linkKey(kind, code))) return { ok: false as const, msg: "This link is not valid." };
  const row = await findByCode(db, store, code);
  if (!row) return { ok: false as const, msg: "This booking was not found." };
  const acct = await bookingAccount(db, store, !!(row.details as BookingDetails).test);
  const ev = await eventFor(store, acct.token, acct.calendarId, row);
  if (!ev) return { ok: false as const, gone: true, msg: "This party is no longer on the calendar (it may already have been declined or removed). Nothing was sent." };
  const i = eventInfo(store, ev, row);
  const draft = kind === "confirm" ? confirmText(store.settings, i) : null;
  return { ok: true as const, info: i, draft, row, ev, acct };
}

const who_ = (v: unknown) => String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const nowStamp = (tz: string) => new Date().toLocaleString("en-US", { timeZone: tz, month: "numeric", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", "");

export async function confirmBooking(db: Db, store: Store, code: string, k: string, subjIn: string, bodyIn: string, whoIn: string, origin: string) {
  const who = who_(whoIn);
  if (!who) return { ok: false, msg: "Please type your name first, so we know who confirmed this party." };
  const v = await staffView(db, store, code, k, "confirm");
  if (!v.ok) return { ok: false, msg: v.msg };
  const { info: i, row, ev, acct } = v;
  if (!i.pending) return { ok: true, msg: `Already confirmed (${i.title}). Nothing more was sent.` };
  if (i.over) return { ok: false, msg: "This time slot was already full (OVERBOOKED). Please call the customer instead of confirming." };
  if (!i.email) return { ok: false, msg: "No customer e-mail found on this event. Please confirm it by hand." };
  const s = store.settings, em = confirmText(s, i), d = row.details as BookingDetails;
  const subj = String(subjIn || "").replace(/[\r\n]+/g, " ").trim() || em.subject;
  const body = String(bodyIn || "").replace(/\r/g, "").trim() || em.text;
  if (body.length > 6000 || subj.length > 300) return { ok: false, msg: "That e-mail is too long. Please shorten it." };
  const token = acct.token, from = acct.mailbox;
  await sendMail(token, {
    from, fromName: s.contact.displayName, replyTo: from, to: d.test ? from : i.email, bcc: d.test ? undefined : from,
    subject: (d.test ? "[TEST] " : "") + subj + (d.test ? ` (would go to ${i.email})` : ""), text: body,
  });
  const ts = nowStamp(s.timeZone);
  d.confirmed_by = who; d.confirmed_at = ts;
  await db.update(bookings).set({ status: "confirmed", details: d, updatedAt: new Date() }).where(eq(bookings.id, row.id));
  const ev2 = await patchEvent(token, acct.calendarId, ev.id, { summary: i.title.replace(/PENDING\s*/i, "").trim(), colorId: "10" });
  await refreshSafe(db, store, { ...row, status: "confirmed", details: d, calendarEventId: ev.id }, await linksFor(origin, row.bookingCode), acct, ev2);
  return { ok: true, msg: `Confirmed by ${who}. PENDING was removed, the calendar event is now green, and the confirmation e-mail was sent to ${d.test ? from + " (test)" : i.email}.` };
}

export async function declinePreview(db: Db, store: Store, code: string, k: string, alt: string) {
  alt = String(alt || "").replace(/\r/g, "").trim();
  if (alt.length < 5) return { ok: false, msg: "Please type the alternative date(s) and time(s) first." };
  if (alt.length > 1500) return { ok: false, msg: "That is too long. Please shorten it." };
  const v = await staffView(db, store, code, k, "decline");
  if (!v.ok) return { ok: false, msg: v.msg };
  if (!v.info.pending && !v.info.over) return { ok: false, msg: "This party was already CONFIRMED, so nothing was changed. Please handle it by hand." };
  const em = declineText(store.settings, v.info, alt);
  return { ok: true, subj: em.subject, body: em.text };
}

export async function declineBooking(db: Db, store: Store, code: string, k: string, alt: string, subjIn: string, bodyIn: string, whoIn: string) {
  const who = who_(whoIn);
  if (!who) return { ok: false, msg: "Please type your name first, so we know who sent this." };
  const p = await declinePreview(db, store, code, k, alt);
  if (!p.ok) return p;
  const v = await staffView(db, store, code, k, "decline");
  if (!v.ok) return { ok: false, msg: v.msg };
  const { info: i, row, ev, acct } = v, s = store.settings, d = row.details as BookingDetails;
  if (!i.email) return { ok: false, msg: "No customer e-mail found on this event. Nothing was changed. Please contact the customer by hand." };
  const subj = String(subjIn || "").replace(/[\r\n]+/g, " ").trim() || p.subj!;
  const body = String(bodyIn || "").replace(/\r/g, "").trim() || p.body!;
  if (body.length > 6000 || subj.length > 300) return { ok: false, msg: "That e-mail is too long. Please shorten it." };
  const token = acct.token, from = acct.mailbox, pre = d.test ? "[TEST] " : "";
  await sendMail(token, { from, fromName: s.contact.displayName, replyTo: from, to: d.test ? from : i.email, subject: pre + subj + (d.test ? ` (would go to ${i.email})` : ""), text: body });
  const ts = nowStamp(s.timeZone);
  try {
    await sendMail(token, {
      from, fromName: s.contact.displayName, to: from, subject: `${pre}[Not available - sent by ${who}] ${subj}`,
      text: `Date/time NOT available e-mail sent by ${who} on ${ts} to ${i.email}. The calendar event was deleted.\n\n----- Copy of the e-mail sent to the customer -----\n\n${body}`,
    });
  } catch { /* the customer e-mail went out; the copy is a record only */ }
  await deleteEvent(token, acct.calendarId, ev.id);
  d.declined_by = who; d.declined_at = ts;
  await db.update(bookings).set({ status: "declined", details: d, updatedAt: new Date() }).where(eq(bookings.id, row.id));
  return { ok: true, msg: `Done (sent by ${who}). The e-mail was sent to ${d.test ? from + " (test)" : i.email} and the calendar event was deleted (the slot is open again). If they ask for a refund, tell the manager.` };
}

/** One day of the calendar for the staff pages (slot by slot). */
export async function staffDay(db: Db, store: Store, ds: string, hiCode: string) {
  const s = store.settings, row = await findByCode(db, store, hiCode);
  const acct = await bookingAccount(db, store, !!(row?.details as BookingDetails | undefined)?.test);
  const evs = await listEvents(acct.token, acct.calendarId, zoned(ds, "00:00", s.timeZone), zoned(addDays(ds, 1), "00:00", s.timeZone));
  const hiRe = new RegExp(`Booking ID: ${hiCode}(?![A-Za-z0-9])`);
  const card = (e: CalEvent) => {
    const t = e.summary ?? "";
    const st = new Date(e.start.dateTime ?? ""), en = new Date(e.end.dateTime ?? "");
    const hm = (x: Date) => x.toLocaleTimeString("en-US", { timeZone: s.timeZone, hour: "numeric", minute: "2-digit" }).replace(" ", "").toLowerCase();
    return {
      title: t, time: `${hm(st)}-${hm(en)}`, hi: hiRe.test(e.description ?? ""),
      kind: /OVERBOOKED/i.test(t) ? "over" : /^\s*closed/i.test(t) ? "closed" : /PENDING/i.test(t) ? "pending" : e.colorId === "10" ? "green" : "other",
    };
  };
  const allDay = evs.filter((e) => !e.start.dateTime).map((e) => e.summary ?? "");
  const timed = evs.filter((e) => e.start.dateTime);
  const closedDay = allDay.some((t) => /^\s*closed/i.test(t));
  const shown = new Set<string>();
  const slots = s.booking.slots.map((id) => {
    const r = slotRange(s, ds, id);
    const inn = timed.filter((e) => Date.parse(e.start.dateTime!) < +r.end && Date.parse(e.end.dateTime!) > +r.start);
    inn.forEach((e) => shown.add(e.id));
    const used = closedDay ? s.booking.roomsPerSlot : inn.some((e) => /^\s*closed/i.test(e.summary ?? "")) ? s.booking.roomsPerSlot : inn.length;
    return { label: slotLabel(s, id), used, rooms: s.booking.roomsPerSlot, events: inn.map(card) };
  });
  const other = timed.filter((e) => !shown.has(e.id)).map(card);
  return { date: ds, label: longDate(ds), allDay, slots, other };
}
