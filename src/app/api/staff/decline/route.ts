import { ctx, fail } from "@/lib/http";
import { declineBooking } from "@/lib/booking/card";

export async function POST(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const b = (await request.json().catch(() => ({}))) as Record<string, string>;
  try {
    return Response.json(await declineBooking(db, store, b.b ?? "", b.k ?? "", b.alt ?? "", b.subject ?? "", b.body ?? "", b.who ?? ""));
  } catch (e) {
    return Response.json({ ok: false, msg: `Something went wrong: ${(e as Error).message}. Check the calendar and try again.` });
  }
}
