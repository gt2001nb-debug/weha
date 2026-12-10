// Re-draw the description of party events made BEFORE this app (Apps Script booking
// apps, the nightly guest list sync, or typed by staff) in the same tidy layout as
// new bookings (Stamford handoff). Facts are read from the old lines; known app lines
// are replaced by the block; anything else is kept (above the block or below the line).
//
// Compatibility with the Apps Scripts that keep running:
// - "Booking ID: <id>" stays as plain text (guest list sync, letters, color job).
// - The guest list and staff print URLs stay in the text exactly as written (raw "&"),
//   so the nightly sync finds them and does not add its lines again.
// - The words "GUEST LIST LINK" stay on the guest list line (the letter-drafting task
//   looks for them).
// - PENDING events are never touched (the old Confirm page reads their Parent/E-mail lines).
import type { Store } from "../store";
import type { CalEvent } from "../google/calendar";
import { addDays, ymd } from "./time";
import { esc } from "./emails";
import { SEP } from "./evdesc";

const KEEP_NOTE = "(anything staff type below this line is kept)";
const md = (ds: string) => `${Number(ds.slice(5, 7))}/${Number(ds.slice(8, 10))}`;
// Raw URL in href (no &amp;), so scripts searching for the exact URL still find it.
const a = (url: string, label: string) => `<a href="${url.replace(/"/g, "%22")}">${esc(label)}</a>`;

type Line = { text: string; href: string; raw: string };

function toLines(desc: string): Line[] {
  const html = desc.replace(/\r/g, "");
  const parts = /<br\s*\/?>|<\/p>|<\/div>/i.test(html) ? html.split(/<br\s*\/?>|<\/p>|<\/div>|\n/i) : html.split("\n");
  return parts.map((raw) => {
    const href = /href="([^"]+)"/i.exec(raw)?.[1]?.replace(/&amp;/g, "&") ?? "";
    const text = raw.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').trim();
    return { text, href, raw };
  });
}

export type Legacy = {
  bookingId: string;
  kind: "store_cash" | "store_zelle" | "online_card" | "online_zelle" | "typed";
  deposit: string; parent: string; phone: string; email: string; theme: string; confirmedBy: string;
  folder: string; form: string; quote: string; receipt: string; receiptLabel: string; extras: string[];
  guestUrl: string; staffUrl: string; submitted: boolean;
  above: string[]; below: string[]; dropped: string[];
};

const URL_RE = /(https?:\/\/[^\s<>"]+)/;

export function parseLegacy(desc: string): Legacy | null {
  if (desc.includes(SEP)) return null; // already in the new layout
  const lines = toLines(desc);
  const idIdx = lines.findIndex((l) => /^Booking ID:\s*\S+/.test(l.text));
  if (idIdx < 0) return null;
  const L: Legacy = {
    bookingId: /^Booking ID:\s*(\S+)/.exec(lines[idIdx].text)![1], kind: "typed", deposit: "", parent: "", phone: "", email: "", theme: "",
    confirmedBy: "", folder: "", form: "", quote: "", receipt: "", receiptLabel: "", extras: [], guestUrl: "", staffUrl: "", submitted: false,
    above: [], below: [], dropped: [],
  };
  lines.forEach((l, i) => {
    const t = l.text, url = l.href || URL_RE.exec(t)?.[1] || "";
    const drop = () => L.dropped.push(t);
    if (i === idIdx) return drop();
    if (!t) return;
    let m: RegExpExecArray | null;
    if ((m = /^Booked by staff - CONFIRMED\.?\s*(.*)$/i.exec(t))) { L.kind = /zelle/i.test(m[1]) ? "store_zelle" : "store_cash"; L.deposit = m[1].trim(); return drop(); }
    if (/^Booked online, deposit PAID by card/i.test(t)) { L.kind = "online_card"; L.deposit = (/NOT confirmed yet\.?\s*(.*)$/i.exec(t)?.[1] ?? "").trim(); return drop(); }
    if (/^Booked online - NOT confirmed yet/i.test(t)) { L.kind = "online_zelle"; return drop(); }
    if (/^Check the (calendar|Zelle deposit)|^Check the calendar, then tap/i.test(t)) return drop();
    if ((m = /^Parent:\s*(.*)$/i.exec(t))) { L.parent = m[1].trim(); return drop(); }
    if ((m = /^Phone:\s*(.*)$/i.exec(t))) { L.phone = m[1].trim(); return drop(); }
    if ((m = /^E-?mail:\s*(.*)$/i.exec(t))) { L.email = m[1].trim(); return drop(); }
    if ((m = /^Theme:\s*(.*)$/i.exec(t))) { L.theme = m[1].trim(); return drop(); }
    if (/^Zelle:\s*[, ]*$/i.test(t)) return drop();
    if ((m = /^Confirmed by:\s*(.*)$/i.exec(t))) { L.confirmedBy = m[1].trim(); return drop(); }
    if (/^CONFIRMED .*\(confirm link\)/i.test(t)) return drop();
    if (/^GUEST LIST LINK\b/i.test(t) && url) { L.guestUrl = url; return drop(); }
    if (/^STAFF PRINT LINK\b/i.test(t) && url) { L.staffUrl = url; return drop(); }
    if (/^GUEST LIST SUBMITTED/i.test(t)) { L.submitted = true; if (!L.staffUrl && url) L.staffUrl = url; return drop(); }
    if (url && /folder/i.test(t)) { L.folder = url; return drop(); }
    if (url && /receipt|zelle screenshot/i.test(t)) { L.receipt = url; L.receiptLabel = /zelle/i.test(t) ? "Zelle screenshot" : "Cash receipt"; return drop(); }
    if (url && /reservation form/i.test(t)) { L.form = url; return drop(); }
    if (url && /quote/i.test(t)) { L.quote = url; return drop(); }
    if (url && /extra doc/i.test(t)) { L.extras.push(url); return drop(); }
    (i < idIdx ? L.above : L.below).push(l.raw.trim());
  });
  return L;
}

/** The new block for an old event. Returns null when the event should be left alone. */
export function renderLegacy(store: Store, ev: CalEvent, L: Legacy, now = new Date()) {
  const s = store.settings, tz = s.timeZone, title = ev.summary ?? "";
  if (/PENDING/i.test(title) || !ev.start.dateTime) return null;
  const st = new Date(ev.start.dateTime), en = new Date(ev.end.dateTime ?? ev.start.dateTime);
  const day = ymd(st, tz), made = ymd(new Date((ev as CalEvent & { created?: string }).created ?? st), tz);
  const close = new Date(st.getTime() - 48 * 3600_000), closed = close.getTime() <= now.getTime();
  const hm = close.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).replace(":00", "");
  const color = ev.colorId ?? "";
  const sent = color === "6" || color === "5" || L.submitted;
  const submitted = color === "5" || L.submitted;
  const out: string[] = [`<b>Booking ID: ${esc(L.bookingId)}</b>`, "", "<b>PROGRESS</b>"];
  out.push(
    L.kind === "store_cash" || L.kind === "store_zelle" ? `✓ ${md(made)} Booked in store${L.deposit ? `, ${esc(L.deposit)}` : ""}`
      : L.kind === "online_card" ? `✓ ${md(made)} Booked online${L.deposit ? `, ${esc(L.deposit)}` : ", card deposit paid"}`
      : L.kind === "online_zelle" ? `✓ ${md(made)} Booked online (Zelle deposit)`
      : `✓ ${md(made)} Added to the calendar by staff`,
  );
  out.push(L.confirmedBy ? `✓ Confirmed by ${esc(L.confirmedBy)}`
    : L.kind === "store_cash" || L.kind === "store_zelle" ? `✓ ${md(made)} Confirmed in store`
      : L.kind === "typed" ? "✓ Confirmed (typed on the calendar)" : "✓ Confirmed");
  out.push(sent ? "✓ Guest list letter sent" : closed ? "○ Guest list letter not sent (link closed)" : `○ Guest list letter (goes out about ${md(addDays(day, -14))})`);
  out.push(submitted ? "✓ Guest list submitted"
    : closed ? `○ Guest list not submitted (link closed ${md(ymd(close, tz))} ${hm})`
      : `○ Guest list submitted (due ${md(addDays(day, -7))}, link closes ${md(ymd(close, tz))} ${hm})`);
  out.push(en.getTime() <= now.getTime() ? `✓ ${md(day)} Party day` : `○ Party day ${md(day)}`);
  out.push("");
  if (L.kind !== "typed" && (L.parent || L.phone || L.email || L.theme)) {
    out.push("<b>PARTY</b>");
    if (L.theme) out.push(`Theme: ${esc(L.theme)}`);
    out.push(`Parent: ${[L.parent, L.phone, L.email].filter(Boolean).map(esc).join(" · ")}`);
    out.push("");
  }
  out.push("<b>GUEST LIST</b>");
  out.push(L.guestUrl || L.staffUrl
    ? `GUEST LIST LINK: ${[L.guestUrl ? a(L.guestUrl, "Parent's guest list link") : "", L.staffUrl ? `${a(L.staffUrl, "Staff print sheet")} (staff only)` : ""].filter(Boolean).join(" · ")}`
    : "Links are added here by the nightly guest list sync");
  const files = [L.folder ? a(L.folder, "Booking folder") : "", L.form ? a(L.form, "Reservation form") : "", L.quote ? a(L.quote, "Price quote") : "",
    L.receipt ? a(L.receipt, L.receiptLabel || "Receipt") : "", ...L.extras.map((u, i) => a(u, `Extra doc ${i + 1}`))].filter(Boolean);
  if (files.length) { out.push("", "<b>FILES</b>", files.join(" · ")); }
  out.push(SEP, KEEP_NOTE);
  const block = out.join("<br>");
  const above = L.above.join("<br>").replace(/(<br>)+$/, "");
  const below = L.below.join("<br>");
  return [above, block, below].filter((x) => x && x.replace(/<br>/g, "").trim()).join("<br>");
}
