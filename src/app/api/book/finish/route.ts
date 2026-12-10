import { ctx, fail } from "@/lib/http";
import { finishCardBooking } from "@/lib/booking/card";
import type { BookingDetails } from "@/lib/booking/types";
import { slotLabel } from "@/lib/booking/emails";
import { usDate } from "@/lib/booking/time";

// Called by the thank-you page after Stripe sends the customer back.
export async function POST(request: Request) {
  const { db, store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const { session_id } = (await request.json().catch(() => ({}))) as { session_id?: string };
  if (!session_id || !/^cs_[A-Za-z0-9_]+$/.test(session_id)) return fail("bad session");
  try {
    const r = await finishCardBooking(db, store, session_id, origin);
    if (!r.ok || !r.row) return Response.json({ ok: false, status: r.status });
    const d = r.row.details as BookingDetails;
    return Response.json({ ok: true, child: d.child_name, date: usDate(r.row.partyDate), time: slotLabel(store.settings, r.row.slotStart), bookingId: r.row.bookingCode, amount: d.amount_cents, test: !!d.test });
  } catch (e) {
    console.log("book/finish", String(e));
    return Response.json({ ok: false, status: "error" });
  }
}
