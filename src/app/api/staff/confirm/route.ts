import { ctx, fail } from "@/lib/http";
import { confirmBooking } from "@/lib/booking/card";

export async function POST(request: Request) {
  const { db, store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const b = (await request.json().catch(() => ({}))) as Record<string, string>;
  try {
    return Response.json(await confirmBooking(db, store, b.b ?? "", b.k ?? "", b.subject ?? "", b.body ?? "", b.who ?? "", origin));
  } catch (e) {
    return Response.json({ ok: false, msg: `Something went wrong: ${(e as Error).message}. Nothing may have been sent; check the calendar and try again.` });
  }
}
