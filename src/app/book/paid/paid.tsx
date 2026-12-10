"use client";
import { useEffect, useState } from "react";

type R = { ok: boolean; status?: string; child?: string; date?: string; time?: string; bookingId?: string; amount?: number; test?: boolean };

// Stripe sends the customer here after paying; this records the booking (once).
export default function Paid() {
  const [r, setR] = useState<R | null>(null);
  const [c, setC] = useState<{ name: string; contact: { phone: string; email: string; address: string }; booking: { confirmWithinHours: number } } | null>(null);
  useEffect(() => {
    const sid = new URLSearchParams(location.search).get("session_id") ?? "";
    fetch("/api/book/config").then((x) => x.json()).then(setC).catch(() => {});
    const go = (n: number) =>
      fetch("/api/book/finish", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session_id: sid }) })
        .then((x) => x.json()).then((j: R) => { if (!j.ok && j.status === "error" && n < 2) setTimeout(() => go(n + 1), 3000); else setR(j); })
        .catch(() => setR({ ok: false, status: "error" }));
    go(0);
  }, []);
  const phone = c?.contact.phone ?? "", hrs = c?.booking.confirmWithinHours ?? 48;
  let body: React.ReactNode = <p>Recording your booking&hellip;</p>;
  if (r?.ok) body = (<>
    <h2>Thank you! Your deposit was received.</h2>
    {r.test && <div className="test"><b>TEST MODE</b> &mdash; no real payment was taken.</div>}
    <p>We received your card payment of ${((r.amount ?? 0) / 100).toFixed(2).replace(/\.00$/, "")} for <b>{r.child}</b>&apos;s party on <b>{r.date}</b> ({r.time}).</p>
    <p className="warn"><b>Your booking is still pending.</b> Paying the deposit does not confirm your booking yet. A confirmation e-mail will follow within {hrs} hours. Please do not send out invitations until you receive it.</p>
    <p>A copy of your completed form will be e-mailed to you within a few minutes (check your spam folder if you do not see it).</p>
    <p className="note">Booking ID: {r.bookingId}</p>
  </>);
  else if (r && r.status === "error") body = (<><h2>Thank you</h2><p>We could not show your booking details right now, but if your card was charged your booking will be recorded within the hour and you will get an e-mail. Questions? Call {phone}.</p></>);
  else if (r) body = (<><h2>Payment not completed</h2><p>We did not receive your payment, so your party is not booked. <a href="/book">Try again</a> or call {phone}.</p></>);
  return (
    <div className="bk"><div className="in" style={{ marginTop: 20 }}>
      {body}
      {c && <p>{c.name}<br />{c.contact.address}<br />{c.contact.phone} &middot; {c.contact.email}</p>}
    </div></div>
  );
}
