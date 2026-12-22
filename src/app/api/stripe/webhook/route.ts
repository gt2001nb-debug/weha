import { ctx } from "@/lib/http";
import { finishCardBooking } from "@/lib/booking/card";
import { finishSignup } from "@/lib/membership/membership";

// Stripe "checkout.session.completed". The session is fetched again from Stripe
// with the secret key, so a forged call cannot book anything.
export async function POST(request: Request) {
  const { db, store, origin } = await ctx(request);
  const ev = (await request.json().catch(() => ({}))) as { type?: string; data?: { object?: { id?: string; object?: string; mode?: string } } };
  const sid = ev.data?.object?.id;
  if (!store || !sid || ev.data?.object?.object !== "checkout.session") return Response.json({ ignored: true });
  if (!/^checkout\.session\.(completed|async_payment_succeeded)$/.test(ev.type ?? "")) return Response.json({ ignored: true });
  try {
    if (ev.data.object.mode === "subscription") return Response.json({ ok: (await finishSignup(db, store, sid, origin)).ok });
    const r = await finishCardBooking(db, store, sid, origin);
    return Response.json({ ok: r.ok });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
