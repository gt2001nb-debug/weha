// E-mail texts for online card bookings (same wording as the Apps Script version, 2026-12-07).
import type { StoreSettings } from "../settings";
import type { BookingDetails } from "./types";
import { quote, money } from "./quote";
import { usDate, daysUntil } from "./time";

type S = StoreSettings;
export const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const first = (name: string) => name.trim().split(/\s+/)[0] || "there";

export const slotLabel = (s: S, slot: string) => s.booking.slotLabels[slot] ?? slot;
export const pkgName = (s: S, code: string) => s.booking.packages.find((p) => p.code === code)?.name ?? code;
export const partyWhen = (d: BookingDetails) => usDate(d.party_date);

export function summaryRows(s: S, d: BookingDetails): [string, string][] {
  const q = quote(s.booking, { packageCode: d.package, additionalKids: d.additional_kids, additionalAdults: d.additional_adults, cheesePizza: d.cheese_pizza, pepperoniPizza: d.pepperoni_pizza });
  return [
    ["Party date", partyWhen(d)], ["Party time", slotLabel(s, d.party_time)], ["Birthday child", d.child_name],
    ["Turning", d.child_age], ["Package", pkgName(s, d.package)], ["Theme", d.theme], ["Approx. children", d.approx_children],
    ["Additional kids / adults", `${d.additional_kids || 0} / ${d.additional_adults || 0}`],
    ["Parent/guardian", d.parent_name], ["Primary phone", d.best_number], ["E-mail", d.email],
    ["Deposit", d.deposit_notes ?? ""],
    ["Extra pizzas (cheese / pepperoni)", d.addon_skip ? "add later" : `${d.cheese_pizza || 0} / ${d.pepperoni_pizza || 0}`],
    ["Balance due on party day", `${money(q.balance)} (incl. CT tax)`],
  ];
}
const summaryHtml = (s: S, d: BookingDetails) =>
  '<table cellpadding="4" style="border-collapse:collapse;font-size:14px">' +
  summaryRows(s, d).map(([k, v]) => `<tr><td style="color:#666">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join("") + "</table>";

const footer = (s: S) => `<p>${esc(s.contact.displayName)}<br>${esc(s.contact.address)}<br>${esc(s.contact.phone)}</p>`;

export function customerPending(s: S, d: BookingDetails, cardTotal: number) {
  const c = s.contact, fee = s.booking.cardFeePercent;
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    `<p>Hi ${esc(first(d.parent_name))},</p>` +
    `<p>Thank you for reaching out and for submitting your party reservation form for <b>${esc(d.child_name)}</b>'s birthday party on <b>${esc(partyWhen(d))}</b> (${esc(slotLabel(s, d.party_time))}). A copy of your completed form is attached.</p>` +
    `<p style="background:#fff4d6;border:1px solid #f0c24b;padding:10px;border-radius:6px"><b>We received your card deposit of ${money(cardTotal).replace(/\.00$/, "")}</b> (${money(s.booking.depositCents).replace(/\.00$/, "")} deposit + ${fee}% booking fee). <b>Your booking is still pending and not confirmed yet.</b> A confirmation e-mail will follow within ${s.booking.confirmWithinHours} hours. Please do not send out invitations until you receive it.</p>` +
    `<p><b>Your price quote is attached.</b> It shows the estimated balance due on the day of the party (including CT tax, after your ${money(s.booking.depositCents).replace(/\.00$/, "")} deposit). If you have any questions, or you think there is a mistake, please contact us right away at ${esc(c.phone)} or ${esc(c.email)}.</p>` +
    summaryHtml(s, d) +
    `<p>If anything above is wrong, just reply to this e-mail or call us at ${esc(c.phone)}.</p>` + footer(s) + "</div>";
  return { subject: `PENDING - Deposit received for ${d.child_name} - ${partyWhen(d)}`, html };
}

export function staffNew(s: S, d: BookingDetails, links: { confirm: string; decline: string; files: { label: string; url: string }[] }) {
  const btn = (href: string, bg: string, label: string, note: string) =>
    `<p style="margin:14px 0"><a href="${esc(href)}" style="display:inline-block;background:${bg};color:#fff;padding:14px 22px;border-radius:10px;font-weight:bold;text-decoration:none;font-size:17px">${label}</a><br><span style="font-size:13px;color:#555">${note}</span></p>`;
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px">' +
    `<p>New <b>online</b> booking from the website: <b>${esc(d.deposit_notes)}</b>. It is on the calendar as <b>PENDING</b> (grey). The customer was told it is pending and that a confirmation e-mail will follow within ${s.booking.confirmWithinHours} hours.</p>` +
    (d.overbooked ? '<p style="color:#b00"><b>WARNING: this time slot was already full when the payment came in. Call the customer to move the party or refund.</b></p>' : "") +
    "<p><b>To do:</b> check the calendar, then tap the green button below to confirm the party: it updates the calendar and e-mails the customer. If the date or time is NOT available, tap the red button instead (do NOT use Reply).</p>" +
    btn(links.confirm, "#1f8c3d", "Confirm this party", "Opens a summary with one Confirm button. It removes PENDING, turns the calendar event green and e-mails the customer. Please do not use Reply.") +
    btn(links.decline, "#c62828", "Date/time NOT available", "Opens a page where you type the alternative date and time. It deletes this calendar event (the slot opens again) and e-mails the customer. Please do not use Reply.") +
    (links.files.length ? `<p style="font-size:16px">${links.files.map((f) => `<a href="${esc(f.url)}"><b>${esc(f.label)}</b></a>`).join(" &middot; ")}</p>` : "") +
    summaryHtml(s, d) + "</div>";
  return {
    subject: `PENDING - New ONLINE booking (paid): ${d.child_name} - ${partyWhen(d)} ${slotLabel(s, d.party_time)} - ${pkgName(s, d.package)}`,
    html,
  };
}

/** Parties under 14 days away get their own steps 1 and 2 (the usual 14-day and 7-day dates have passed). */
export function confirmText(s: S, i: { child: string; when: string; date: string; pkg: string; parent: string }) {
  const c = s.contact;
  const soon = daysUntil(i.date, s.timeZone) < 14;
  const subject = `CONFIRMED - ${i.child}'s birthday party at ${c.displayName} (${i.when})`;
  const text = `Hi ${first(i.parent)},\n\n` +
    `Great news! ${i.child}'s birthday party at ${c.displayName} is confirmed. We have received your ${money(s.booking.depositCents).replace(/\.00$/, "")} deposit, so you can now send out your invitations.\n\n` +
    "YOUR PARTY\n" + `- Birthday child: ${i.child}\n` + `- Date and time: ${i.when}\n` + `- Package: ${i.pkg}\n\n` +
    "WHAT TO EXPECT NEXT\n" +
    (soon ? "1. In the next day or two: we" : "1. About 14 days before the party: we") + " will email you a private guest list link. Use it to tell us who is coming and to answer a few quick questions (socks, pizza, balloon arch colors). We will also send a waiver link for your guests to fill out before they arrive.\n" +
    (soon ? "2. As soon as you get the link: please submit your guest list. Your party is coming up soon, so we need it right away.\n" : "2. 7 days before the party: your guest list is due.\n") +
    "3. 48 hours before the party: the guest list link closes. Once you submit your list, it is locked.\n" +
    "4. On the day of the party: the remaining balance shown on your quote is due.\n\n" +
    "GOOD TO KNOW\n" + `- All kids need grippy socks. We sell them for ${s.booking.sockPrice} a pair. Adults need at least regular socks.\n\n` +
    `If you have any questions, just reply to this email or call us at ${c.phone}.\n\n` +
    `Thank you,\n${c.displayName}\n${c.address}`;
  return { subject, text };
}

export function declineText(s: S, i: { child: string; when: string; parent: string }, alt: string) {
  const c = s.contact;
  const subject = `About your party request at ${c.displayName} (${i.child}, ${i.when})`;
  const text = `Hi ${first(i.parent)},\n\nThank you for choosing ${c.displayName} for ${i.child}'s birthday party. Unfortunately, the date and time you picked is no longer available:\n\n${i.when}\n\n` +
    `We would love to host your party. Here are the dates and times we can offer instead:\n\n${alt}\n\n` +
    "Just reply to this e-mail with the option that works best for you, and we will set it up. Your deposit stays with your booking and will be applied to the new date.\n\n" +
    "If none of these work for you, or you would rather cancel, please reply and let us know and our manager will take care of a refund.\n\n" +
    "We are sorry for the inconvenience and thank you for your understanding.\n\n" +
    `Thank you,\n${c.displayName}\n${c.phone}\n${c.address}`;
  return { subject, text };
}
