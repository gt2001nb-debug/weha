import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { bookingAccount } from "@/lib/booking/account";
import { availability } from "@/lib/booking/slots";

// Staff (in store): from today, 365 days ahead.
export async function GET(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const a = await bookingAccount(db, store);
  return Response.json({ ...(await availability(store.settings, a.token, a.calendarId, true)), user }, { headers: { "cache-control": "no-store" } });
}
