// Builds the filled reservation form and the price quote as PDFs IN THE BROWSER
// (keeps the server inside the free plan's CPU limit). Same layout as the
// Apps Script version (card booking, Dec 2026).
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { quote, money } from "./quote";
import type { StoreSettings } from "../settings";

export type PdfData = {
  bookingId: string;
  party_date: string; // YYYY-MM-DD
  party_time: string; // "10:00"
  child_name: string; child_age: string; approx_children: string;
  parent_name: string; best_number: string; secondary_number: string;
  email: string; secondary_email: string;
  package: string; // code
  additional_kids: string; additional_adults: string; theme: string;
  addon_skip: boolean; cheese_pizza: string; pepperoni_pizza: string;
  initials: string[]; parent_name_p2: string; signed_date: string;
  signature_png: string; signature2_png: string;
  submitted_at: string; // "12/10/2026 1:23 AM"
  /** In-store bookings: how the deposit was paid. Online card bookings leave it out. */
  pay?: { method: "cash" | "zelle"; amountCents: number; date: string; by: string };
};
type B = StoreSettings["booking"];

const plain = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E]/g, (c) => ({ "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-" })[c] ?? "");
const dataUrlBytes = (u: string) => Uint8Array.from(atob(u.split(",")[1] ?? ""), (c) => c.charCodeAt(0));
// The PDF's radio values (party_time) are the old slot ids.
const PDF_SLOT: Record<string, string> = { "10:00": "10am", "12:30": "1230pm", "15:00": "3pm", "17:30": "530pm" };

export async function buildFormPdf(template: ArrayBuffer, b: B, p: PdfData, contactPhone: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(template);
  const form = doc.getForm();
  const T = (n: string, v: unknown) => { try { form.getTextField(n).setText(plain(v)); } catch { /* field missing */ } };
  const R = (n: string, v: string) => { try { if (v) form.getRadioGroup(n).select(v); } catch { /* option missing */ } };
  const pk = b.packages.find((x) => x.code === p.package);
  const pkgName = pk?.name ?? p.package;
  const [y, m, d] = p.party_date.split("-");
  T("party_month", m); T("party_day", d); T("party_year", y);
  T("child_name", p.child_name); T("child_age", p.child_age); T("approx_children", p.approx_children);
  T("parent_name", p.parent_name); T("best_number", p.best_number); T("secondary_number", p.secondary_number);
  T("secondary_email", p.secondary_email); T("additional_kids", p.additional_kids); T("additional_adults", p.additional_adults);
  T("theme", !/premium/i.test(pkgName) && !p.theme ? "Happy Birthday (Basic)" : p.theme);
  T("email", "");
  T("date_p1", p.signed_date); T("parent_name_p2", p.parent_name_p2); T("date_p2", p.signed_date);
  p.initials.forEach((v, i) => T(`initial_${String(i + 1).padStart(2, "0")}`, v.toUpperCase()));
  R("party_time", PDF_SLOT[p.party_time] ?? ""); R("package", pkgName); R("deposit", pkgName);
  for (const n of ["signature_p1", "signature_p2"]) {
    try {
      const f = form.getField(n);
      // Signature widgets have no appearance; give them an empty one so flatten() works.
      f.acroField.getWidgets().forEach((w) => { if (!w.getAppearances()) w.setNormalAppearance(doc.context.register(doc.context.formXObject([], { BBox: [0, 0, 1, 1] }))); });
      form.removeField(f);
    } catch { /* none */ }
  }
  form.flatten();

  const pg = doc.getPages()[0], H = 792;
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const white = (x0: number, t: number, x1: number, bt: number) => pg.drawRectangle({ x: x0, y: H - bt, width: x1 - x0, height: bt - t, color: rgb(1, 1, 1) });
  const txt = (s: string, x: number, base: number, size: number, f: PDFFont = F, c = rgb(0, 0, 0), page: PDFPage = pg) => page.drawText(plain(s), { x, y: H - base, size, font: f, color: c });
  const fit = (s: string, maxW: number, size: number, f: PDFFont = F) => { s = plain(s); while (size > 6 && f.widthOfTextAtSize(s, size) > maxW) size -= 0.5; return size; };
  const wrap = (s: string, maxW: number, size: number, f: PDFFont = F) => { const out: string[] = []; let line = ""; s.split(" ").forEach((w) => { const t = line ? line + " " + w : w; if (f.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t; }); if (line) out.push(line); return out; };
  const rt = (s: string, xr: number, base: number, size: number, f: PDFFont = F, c = rgb(0, 0, 0)) => txt(s, xr - f.widthOfTextAtSize(plain(s), size), base, size, f, c);

  // CARD / CASH / ZELLE badge + time stamp
  const pay = p.pay, how = pay ? (pay.method === "zelle" ? "Zelle" : "cash") : "credit/debit card";
  const badge = pay ? pay.method.toUpperCase() : "CARD";
  const bcol = !pay ? rgb(0.1, 0.35, 0.75) : pay.method === "zelle" ? rgb(0.45, 0.2, 0.62) : rgb(0.12, 0.55, 0.24);
  const dep = money(pay ? pay.amountCents : b.depositCents).replace(/\.00$/, "");
  pg.drawRectangle({ x: 36, y: H - 62, width: 78, height: 28, color: bcol });
  txt(badge, 75 - FB.widthOfTextAtSize(badge, 18) / 2, 55, 18, FB, rgb(1, 1, 1));
  txt(`Submitted: ${p.submitted_at} ET`, 36, 74, 8.5, F, rgb(0.25, 0.25, 0.25));
  // "e-mail" -> "Primary e-mail"
  white(70, 373, 272, 389);
  txt("Primary e-mail", 72, 384, 10.5);
  pg.drawLine({ start: { x: 145, y: H - 386 }, end: { x: 267, y: H - 386 }, thickness: 0.6, color: rgb(0, 0, 0) });
  if (p.email) txt(p.email, 147, 383.5, fit(p.email, 119, 10));
  // Deposit line
  white(176, 492, 545, 517);
  txt(pay ? `Deposit ${dep} paid by ${how} on ${pay.date}, received by ${pay.by}.` : `Deposit paid by credit/debit card (${dep} + ${b.cardFeePercent}% booking fee).`, 180, 505, fit(pay ? `Deposit ${dep} paid by ${how} on ${pay.date}, received by ${pay.by}.` : "x", 360, 12));
  // Terms + itemized quote on page 1
  white(70, 555.5, 545, 659);
  const q = quote(b, { packageCode: p.package, additionalKids: p.additional_kids, additionalAdults: p.additional_adults, cheesePizza: p.addon_skip ? 0 : p.cheese_pizza, pepperoniPizza: p.addon_skip ? 0 : p.pepperoni_pizza, depositCents: pay?.amountCents });
  const gray = rgb(0.35, 0.35, 0.35);
  let y2 = 566;
  wrap(`I understand that the deposit is non-refundable and serves solely to secure the date and time of the event. ${pay ? `The deposit was paid in person by ${how}.` : `The deposit was paid by credit/debit card (a ${b.cardFeePercent}% booking fee applies).`}`, 470, 10).forEach((l) => { txt(l, 72, y2, 10); y2 += 11.5; });
  txt("Add-ons & price quote", 72, 592, 10, FB);
  rt(`Booking ID ${p.bookingId}`, 538, 592, 8.5, F, gray);
  pg.drawLine({ start: { x: 72, y: H - 595 }, end: { x: 538, y: H - 595 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
  let yy = 605;
  q.lines.forEach((l, i) => {
    const desc = l.name + (i === 0 ? ` - incl. ${q.pkg.includedKids} kids, ${q.pkg.includedAdults} adults, ${b.includedPizzas} pizzas` : "");
    txt(desc, 72, yy, fit(desc, 215, 8.5));
    rt(`${l.qty} x ${money(l.cents)}`, 312, yy, 8.5);
    rt(money(l.qty * l.cents), 368, yy, 8.5);
    yy += 10;
  });
  const row = (label: string, amt: string, base: number, bold = false) => { const f = bold ? FB : F; txt(label, 395, base, bold ? 8 : 8.5, f); rt(amt, 538, base, 8.5, f); };
  row("Sub total", money(q.sub), 605);
  row(`CT tax (${b.taxPercent}%)`, money(q.tax), 615);
  row(`Deposit paid by ${pay ? (pay.method === "zelle" ? "Zelle" : "cash") : "card"}`, "-" + money(q.dep), 625);
  pg.drawRectangle({ x: 392, y: H - 641, width: 148, height: 13, color: rgb(0.9, 0.9, 0.9) });
  row("Balance due on party day", money(q.balance), 637, true);
  const note = `Balance is due on the party day; extra services are billed separately. Questions or see a mistake? Call ${contactPhone} right away.`;
  txt(note, 72, 655.5, fit(note, 466, 7.5), F, gray);
  // Staff row: Deposit $ / Collected by / Quote #
  txt(String((pay ? pay.amountCents : b.depositCents) / 100), 275, 706, 10);
  txt(pay ? pay.by : "Card", 396, 706, fit(pay ? pay.by : "Card", 80, 10));
  txt(p.bookingId, 497, 706, fit(p.bookingId, 62, 9));
  // Signatures: deposit terms (page 1), form (page 2)
  try {
    const s1 = await doc.embedPng(dataUrlBytes(p.signature_png));
    const s2 = await doc.embedPng(dataUrlBytes(p.signature2_png));
    const pages = doc.getPages();
    pages[0].drawImage(s2, { x: 122, y: 100, width: 86, height: 26 });
    pages[1].drawImage(s1, { x: 347, y: 67, width: 80, height: 24 });
  } catch { /* no signature images */ }
  return doc.save({ useObjectStreams: true });
}

export async function buildQuotePdf(b: B, p: PdfData, c: StoreSettings["contact"], slotLabel: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pg = doc.addPage([612, 792]), H = 792;
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const txt = (s: string, x: number, top: number, size = 10, f: PDFFont = F, col = rgb(0.13, 0.13, 0.13)) => pg.drawText(plain(s), { x, y: H - top, size, font: f, color: col });
  const rt = (s: string, xr: number, top: number, size = 10, f: PDFFont = F, col = rgb(0.13, 0.13, 0.13)) => txt(s, xr - f.widthOfTextAtSize(plain(s), size), top, size, f, col);
  const gray = rgb(0.4, 0.4, 0.4), L = 40, R = 572;
  const q = quote(b, { packageCode: p.package, additionalKids: p.additional_kids, additionalAdults: p.additional_adults, cheesePizza: p.addon_skip ? 0 : p.cheese_pizza, pepperoniPizza: p.addon_skip ? 0 : p.pepperoni_pizza, depositCents: p.pay?.amountCents });
  const [yy, mm, dd] = p.party_date.split("-");
  const today = new Date().toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });

  txt(c.displayName, L, 50, 14, FB);
  const addr = c.address.split(",").map((x) => x.trim());
  [addr[0], addr.slice(1).join(", "), c.phone, c.email].forEach((l, i) => txt(l, L, 66 + i * 13, 10));
  rt("QUOTE", R, 58, 26);
  rt(`Booking ID: ${p.bookingId}`, R, 76, 10, FB);
  txt("Bill To", L, 140, 10, F, gray);
  txt(p.parent_name, L, 154, 10, FB); txt(p.best_number, L, 167); txt(p.email, L, 180);
  rt(`Quote Date: ${today}`, R, 140);
  rt(`Party: ${mm}/${dd}/${yy}, ${slotLabel}`, R, 154, 10, FB);
  rt(`Birthday child: ${p.child_name}`, R, 167);
  if (p.theme) rt(`Theme: ${p.theme}`, R, 180);

  let top = 210;
  pg.drawRectangle({ x: L, y: H - top - 14, width: R - L, height: 22, color: rgb(0.235, 0.239, 0.227) });
  const white = rgb(1, 1, 1);
  txt("#", L + 8, top + 2, 10, F, white); txt("Item & Description", L + 30, top + 2, 10, F, white);
  rt("Qty", 380, top + 2, 10, F, white); rt("Rate", 470, top + 2, 10, F, white); rt("Amount", R - 8, top + 2, 10, F, white);
  top += 30;
  q.lines.forEach((l, i) => {
    txt(String(i + 1), L + 8, top); txt(l.name, L + 30, top);
    if (l.note) txt(l.note, L + 30, top + 12, 8.5, F, gray);
    rt(String(l.qty), 380, top); rt(money(l.cents), 470, top); rt(money(l.qty * l.cents), R - 8, top);
    top += l.note ? 26 : 18;
    pg.drawLine({ start: { x: L, y: H - top + 6 }, end: { x: R, y: H - top + 6 }, thickness: 0.5, color: rgb(0.85, 0.85, 0.85) });
    top += 6;
  });
  top += 10;
  const tot = (label: string, v: string, bold = false) => { txt(label, 330, top, 10, bold ? FB : F); rt(v, R - 8, top, 10, bold ? FB : F); top += 18; };
  tot("Sub Total", money(q.sub));
  tot(`CT (${b.taxPercent}%)`, money(q.tax));
  tot(`Deposit paid by ${p.pay ? (p.pay.method === "zelle" ? "Zelle" : "cash") : "card"}`, "-" + money(q.dep));
  if (!p.pay) txt(`(the ${b.cardFeePercent}% booking fee is not part of the deposit)`, 330, top - 7, 7.5, F, gray);
  top += 10;
  pg.drawRectangle({ x: 325, y: H - top - 5, width: R - 325, height: 18, color: rgb(0.95, 0.95, 0.95) });
  tot("Balance due on the day of the event", money(q.balance), true);
  top += 20;
  const para = (title: string, body: string) => {
    txt(title, L, top, 10, F, gray); top += 14;
    let line = "";
    for (const w of body.split(" ")) {
      const t = line ? line + " " + w : w;
      if (F.widthOfTextAtSize(plain(t), 10) > R - L) { txt(line, L, top); top += 13; line = w; } else line = t;
    }
    if (line) { txt(line, L, top); top += 13; }
    top += 10;
  };
  para("Notes", `Both packages include ${b.includedPizzas} cheese pizzas. The remaining balance is paid on the day of the party. Additional guests or services on the day will be added to the final bill. If you have any questions or think there is a mistake, please contact us right away at ${c.phone} or ${c.email}.`);
  para("Terms & Conditions", "This quote is based on services you have requested. The final invoice may vary if additional services are added at a later time.");
  return doc.save();
}
