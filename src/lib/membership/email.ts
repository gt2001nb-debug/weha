import type { Store } from "../store";
import { esc } from "../booking/emails";
import type { PassInfo } from "./membership";

export function passMail(store: Store, p: PassInfo, url: string, qr: string) {
  const c = store.settings.contact;
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222;max-width:560px">' +
    `<p>Hi ${esc(p.parent.split(/\s+/)[0] || "there")},</p>` +
    `<p>Welcome! Your ${esc(p.name)} for <b>${esc(p.children)}</b> is active. Show this QR code at the front desk each time you visit. It also lets in ${p.adults} adults for free.</p>` +
    `<p style="text-align:center"><img src="${esc(qr)}" width="240" height="240" alt="Your pass QR code"></p>` +
    `<p style="text-align:center"><a href="${esc(url)}" style="display:inline-block;background:${store.settings.branding.colors.primary};color:#fff;padding:14px 22px;border-radius:30px;font-weight:bold;text-decoration:none">Open my pass</a></p>` +
    `<p>Your card is charged ${esc(p.total)} (tax included) every ${esc(p.interval)} until you cancel. To cancel or change your card, open your pass and tap <b>Manage or cancel</b>. After you cancel, your pass works until the end of the time you have paid for.</p>` +
    "<p>Please keep this e-mail to yourself: the button above opens your billing page.</p>" +
    `<p>${esc(c.displayName)}<br>${esc(c.address)}<br>${esc(c.phone)}</p></div>`;
  return { subject: `Your ${p.name} - ${c.displayName}`, html };
}
