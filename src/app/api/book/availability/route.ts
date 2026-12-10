import { ctx, fail } from "@/lib/http";
import { bookingAccount } from "@/lib/booking/account";
import { availability } from "@/lib/booking/slots";

// Open dates and start times (true/false only; never how many rooms are left).
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const a = await bookingAccount(db, store);
  return Response.json(await availability(store.settings, a.token, a.calendarId), { headers: { "cache-control": "no-store" } });
}
