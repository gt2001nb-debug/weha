import { ctx, fail } from "@/lib/http";
import { findByCode, linkKey } from "@/lib/booking/card";
import { partySummary } from "@/lib/booking/guest";
import { staffUser } from "@/lib/auth/staff";

// Staff print sheet (signed link from the calendar event).
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url), b = u.searchParams.get("b") ?? "";
  if (u.searchParams.get("k") !== (await linkKey("print", b))) return fail("bad key", 403);
  if (!(await staffUser(request, store))) return Response.json({ ok: false, error: "login" }, { status: 401 });
  const row = await findByCode(db, store, b);
  if (!row) return fail("not found", 404);
  return Response.json({ ok: true, party: partySummary(store, row, true) }, { headers: { "cache-control": "private, no-store" } });
}
