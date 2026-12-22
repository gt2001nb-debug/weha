// Membership pass: a Stripe subscription per family, one unit per child.
// Stripe is the source of truth; nothing about payment is copied into our database.
import { and, eq, asc } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { passEvents } from "../db/schema";
import type { Store } from "../store";
import { sign } from "../auth/admin";
import { stripe, stripePublishableKey, stripeTestMode, type CheckoutSession } from "../stripe";
import { bookingAccount } from "../booking/account";
import { sendMail } from "../google/gmail";
import { money } from "../booking/quote";
import { ymd } from "../booking/time";
import { passMail } from "./email";
import { normPhone, passPrice, passStatus, type StripeSub } from "./status";

const bad = (msg: string, code = "bad") => Object.assign(new Error(msg), { code });
type List<T> = { data: T[]; has_more: boolean };

/** The store's pass settings, or an error when sign-up must not run. */
export function membershipOf(store: Store) {
  const m = store.settings.membership;
  if (!m) throw bad("This store has no membership pass", "closed");
  // Two locks before real cards: the store must allow it, and never while it bills daily.
  if (!stripeTestMode() && (!m.allowLive || m.interval === "day")) throw bad("Membership sign-up is only open in test mode", "closed");
  return m;
}

// ---------- Links and the QR code ----------
// The QR holds only "<subscription id>.<signature>", so it can't be guessed or made up.
// Changing the card or cancelling needs a second key that is NOT in the QR, so a photo
// of someone's QR can't be used to cancel their pass.
const passSig = async (sub: string) => (await sign(`pass:${sub}`)).slice(0, 24);
const manageSig = async (sub: string) => (await sign(`pass-manage:${sub}`)).slice(0, 24);
export const passToken = async (sub: string) => `${sub}.${await passSig(sub)}`;
const TOKEN = /^(sub_[A-Za-z0-9]+)\.([A-Za-z0-9_-]{24})$/;

export async function readToken(token: string) {
  const m = TOKEN.exec(token.trim());
  return m && m[2] === (await passSig(m[1])) ? m[1] : null;
}
export async function passUrl(origin: string, sub: string) {
  return `${origin}/membership/pass?t=${await passToken(sub)}&m=${await manageSig(sub)}`;
}

// ---------- Stripe set-up, made on first use and then found again ----------
async function priceId(store: Store) {
  const m = membershipOf(store);
  const key = `${store.slug}_pass_${m.interval}_${m.priceCents}`;
  const found = await stripe<List<{ id: string }>>("GET", `prices?active=true&lookup_keys[]=${key}`);
  if (found.data[0]) return found.data[0].id;
  const p = await stripe<{ id: string }>("POST", "prices", {
    currency: "usd", unit_amount: String(m.priceCents), "recurring[interval]": m.interval, tax_behavior: "exclusive",
    lookup_key: key, "product_data[name]": `${m.name} (per child) - ${store.settings.contact.displayName}`,
  }, { idempotencyKey: key });
  return p.id;
}

async function taxRateId(store: Store) {
  const m = membershipOf(store);
  if (!m.taxPercent) return null;
  const all = await stripe<List<{ id: string; percentage: number; inclusive: boolean; metadata: Record<string, string> }>>("GET", "tax_rates?active=true&limit=100");
  const hit = all.data.find((t) => t.metadata.membership === store.slug && t.percentage === m.taxPercent && !t.inclusive);
  if (hit) return hit.id;
  const t = await stripe<{ id: string }>("POST", "tax_rates", {
    display_name: "Sales tax", percentage: String(m.taxPercent), inclusive: "false", country: "US", state: "CT", jurisdiction: "US - CT",
    "metadata[membership]": store.slug,
  }, { idempotencyKey: `${store.slug}_pass_tax_${m.taxPercent}` });
  return t.id;
}

async function portalConfigId(store: Store) {
  const all = await stripe<List<{ id: string; metadata: Record<string, string> }>>("GET", "billing_portal/configurations?active=true&limit=100");
  const hit = all.data.find((c) => c.metadata.membership === store.slug);
  if (hit) return hit.id;
  const c = await stripe<{ id: string }>("POST", "billing_portal/configurations", {
    "business_profile[headline]": `${store.settings.contact.displayName} membership`,
    "features[invoice_history][enabled]": "true",
    "features[payment_method_update][enabled]": "true",
    "features[subscription_cancel][enabled]": "true",
    "features[subscription_cancel][mode]": "at_period_end",
    "metadata[membership]": store.slug,
  }, { idempotencyKey: `${store.slug}_pass_portal` });
  return c.id;
}

// ---------- 1. Sign up ----------
// The card form inside our page needs matching versions of the API and of Stripe.js
// (js.stripe.com/endive, loaded in signup.tsx). Change both together.
const EMBED_VERSION = "2026-12-16.endive";

const Signup = z.object({
  parent_name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  phone: z.string().transform((v, c) => normPhone(v) ?? (c.addIssue({ code: "custom", message: "phone" }), z.NEVER)),
  children: z.array(z.string().trim().min(1).max(40)).min(1),
  agree: z.literal(true),
  website: z.string().optional(), // hidden field; only bots fill it in
});

export async function startSignup(store: Store, input: unknown, origin: string) {
  const m = membershipOf(store);
  if (m.appUrl) throw bad("The pass is sold only in the parents' app", "closed");
  const f = Signup.parse(input);
  if (f.website) throw bad("spam");
  if (f.children.length > m.maxChildren) throw bad(`Up to ${m.maxChildren} children per sign-up`);
  const [price, tax] = await Promise.all([priceId(store), taxRateId(store)]);
  const meta: Record<string, string> = {
    membership: store.slug, parent: f.parent_name, email: f.email, phone: f.phone, children: f.children.join(", "),
    agreed_at: new Date().toISOString(),
  };
  const pk = stripePublishableKey(), back = `${origin}/membership/pass?session_id={CHECKOUT_SESSION_ID}`;
  const sess = await stripe<CheckoutSession & { client_secret?: string }>("POST", "checkout/sessions", {
    mode: "subscription",
    "allowed_payment_method_types[0]": "card", // card + Apple Pay + Google Pay, like the booking page
    customer_email: f.email,
    "line_items[0][price]": price,
    "line_items[0][quantity]": String(f.children.length),
    "automatic_tax[enabled]": "false", // the fixed CT rate below is used instead
    ...(tax ? { "subscription_data[default_tax_rates][0]": tax } : {}),
    "subscription_data[description]": `${m.name}: ${meta.children}`,
    ...Object.fromEntries(Object.entries(meta).map(([k, v]) => [`subscription_data[metadata][${k}]`, v])),
    "metadata[membership]": store.slug,
    ...(pk ? { ui_mode: "embedded_page", return_url: back } : { success_url: back, cancel_url: `${origin}/membership` }),
  }, pk ? { version: EMBED_VERSION } : {});
  return pk ? { clientSecret: sess.client_secret, publishableKey: pk } : { url: sess.url };
}

// ---------- 2. Paid: give the pass and e-mail it once. Safe to call many times. ----------
export async function finishSignup(db: Db, store: Store, sessionId: string, origin: string) {
  const sess = await stripe<CheckoutSession & { subscription: string | null; metadata: Record<string, string> }>("GET", `checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (sess.metadata?.membership !== store.slug || !sess.subscription) return { ok: false as const, status: "unknown" };
  if (sess.status !== "complete" || sess.payment_status !== "paid") return { ok: false as const, status: sess.status };
  const url = await passUrl(origin, sess.subscription);
  await mailPass(db, store, await getSub(store, sess.subscription), url, origin).catch((e) => console.log("membership mail", String(e)));
  return { ok: true as const, url };
}

async function mailPass(db: Db, store: Store, sub: StripeSub, url: string, origin: string) {
  const s = store.settings, id = `mail:${sub.id}`;
  // The fixed id lets only one caller send it.
  const claim = await db.insert(passEvents)
    .values({ id, storeId: store.id, subscriptionId: sub.id, kind: "mail", day: ymd(new Date(), s.timeZone) })
    .onConflictDoNothing().returning({ id: passEvents.id });
  if (!claim.length) return;
  try {
    const acct = await bookingAccount(db, store);
    const mail = passMail(store, describe(store, sub), url, `${origin}/api/membership/qr?t=${await passToken(sub.id)}`);
    // Same rule as bookings: in test mode mail goes only to the test mailbox.
    await sendMail(acct.token, {
      from: acct.mailbox, fromName: s.contact.displayName, replyTo: acct.mailbox, to: acct.test ? acct.mailbox : sub.metadata.email,
      subject: acct.test ? `[TEST] ${mail.subject} (would go to ${sub.metadata.email})` : mail.subject, html: mail.html,
    });
  } catch (e) {
    await db.delete(passEvents).where(eq(passEvents.id, id)); // so the next call can try again
    throw e;
  }
}

// ---------- Reading passes ----------
export async function getSub(store: Store, id: string) {
  const sub = await stripe<StripeSub>("GET", `subscriptions/${encodeURIComponent(id)}`);
  if (sub.metadata.membership !== store.slug) throw bad("not a pass of this store", "not_found");
  return sub;
}

type Invoice = { id: string; created: number; status: string; total: number; amount_paid: number; attempt_count: number; billing_reason: string };
const invoicesOf = (id: string, status = "") =>
  stripe<List<Invoice>>("GET", `invoices?subscription=${encodeURIComponent(id)}&limit=100${status && `&status=${status}`}`);

async function statusOf(store: Store, sub: StripeSub) {
  let since: number | null = null;
  if (sub.status === "past_due") {
    const open = (await invoicesOf(sub.id, "open")).data;
    since = open.length ? Math.min(...open.map((i) => i.created)) : null;
  }
  return passStatus(sub, store.settings.membership?.graceDays ?? 0, since);
}

/** The pass in plain values, from what this member actually signed up for. */
export function describe(store: Store, sub: StripeSub) {
  const m = store.settings.membership!, it = sub.items.data[0], n = it?.quantity ?? 1;
  const priceCents = it?.price.unit_amount ?? m.priceCents;
  return {
    name: m.name, children: sub.metadata.children ?? "", count: n, adults: n * m.adultsPerChild,
    parent: sub.metadata.parent ?? "", interval: it?.price.recurring?.interval ?? m.interval,
    total: money(passPrice({ priceCents, taxPercent: m.taxPercent }, n).total),
  };
}
export type PassInfo = ReturnType<typeof describe>;

/** For the customer's own pass page. */
export async function customerPass(store: Store, token: string, manage: string | null) {
  const id = await readToken(token);
  if (!id) throw bad("bad pass", "not_found");
  const sub = await getSub(store, id);
  return { ...describe(store, sub), ...(await statusOf(store, sub)), canManage: manage === (await manageSig(id)), test: !sub.livemode };
}

/** Stripe's own page for changing the card, seeing receipts or cancelling. */
export async function portalUrl(store: Store, token: string, manage: string, origin: string) {
  const id = await readToken(token);
  if (!id || manage !== (await manageSig(id))) throw bad("bad link", "not_found");
  const sub = await getSub(store, id);
  const sess = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
    customer: sub.customer, configuration: await portalConfigId(store), return_url: await passUrl(origin, id),
  });
  return sess.url;
}

// ---------- Front desk ----------
const scansToday = (db: Db, store: Store, id: string) =>
  db.select().from(passEvents).where(and(
    eq(passEvents.storeId, store.id), eq(passEvents.subscriptionId, id), eq(passEvents.kind, "scan"),
    eq(passEvents.day, ymd(new Date(), store.settings.timeZone)),
  )).orderBy(asc(passEvents.createdAt)).limit(1);

/** A scanned QR, or a pass picked from the search: shows it and records the visit. */
export async function checkIn(db: Db, store: Store, id: string, staff: string) {
  const sub = await getSub(store, id);
  const st = await statusOf(store, sub);
  const earlier = (await scansToday(db, store, id))[0];
  if (st.letIn) {
    await db.insert(passEvents).values({
      storeId: store.id, subscriptionId: id, kind: "scan", day: ymd(new Date(), store.settings.timeZone), result: st.state, staff,
    });
  }
  return { ...describe(store, sub), ...st, seenToday: earlier ? Math.floor(earlier.createdAt.getTime() / 1000) : null, test: !sub.livemode };
}

/** Newest passes first, or only those matching a phone number, e-mail or name. */
export async function listPasses(store: Store, query = "") {
  const subs: StripeSub[] = [];
  let after = "", more = true;
  for (let page = 0; page < 5 && more; page++) {
    const r = await stripe<List<StripeSub>>("GET", `subscriptions?status=all&limit=100${after && `&starting_after=${after}`}`);
    subs.push(...r.data);
    more = r.has_more;
    after = r.data.at(-1)?.id ?? "";
  }
  const q = query.trim().toLowerCase(), digits = q.replace(/\D/g, "");
  const byPhone = digits.length >= 4 && !/[a-z@]/.test(q);
  const hits = subs.filter((s) => {
    const m = s.metadata;
    if (m.membership !== store.slug) return false;
    if (!q) return true;
    return byPhone ? (m.phone ?? "").includes(digits) : `${m.parent} ${m.email} ${m.children}`.toLowerCase().includes(q);
  }).slice(0, 50);
  const passes = await Promise.all(hits.map(async (s) => ({
    id: s.id, ...describe(store, s), ...(await statusOf(store, s)), phone: s.metadata.phone ?? "", email: s.metadata.email ?? "", joined: s.created,
  })));
  return { passes, more };
}

/** Every charge of one pass, newest first. */
export async function passCharges(store: Store, id: string) {
  await getSub(store, id);
  return (await invoicesOf(id)).data.map((i) => ({
    id: i.id, at: i.created, status: i.status, total: money(i.total), tries: i.attempt_count, first: i.billing_reason === "subscription_create",
  }));
}
