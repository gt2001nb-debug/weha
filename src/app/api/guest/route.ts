import { ctx, fail } from "@/lib/http";
import { findByGuestToken } from "@/lib/booking/card";
import { partySummary } from "@/lib/booking/guest";

// Parent's guest list link: party summary (the guest list form comes in a later step).
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const row = await findByGuestToken(db, store, new URL(request.url).searchParams.get("t") ?? "");
  if (!row || !["pending", "confirmed"].includes(row.status)) return fail("not found", 404);
  return Response.json({ ok: true, party: partySummary(store, row, false) }, { headers: { "cache-control": "no-store" } });
}
