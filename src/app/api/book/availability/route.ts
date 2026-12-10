import { ctx, fail } from "@/lib/http";
import { googleAccessToken } from "@/lib/google/auth";
import { availability } from "@/lib/booking/slots";

// Open dates and start times (true/false only; never how many rooms are left).
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const token = await googleAccessToken(db, store.id);
  return Response.json(await availability(store.settings, token), { headers: { "cache-control": "no-store" } });
}
