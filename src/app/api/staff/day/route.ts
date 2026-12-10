import { ctx, fail } from "@/lib/http";
import { linkKey, staffDay } from "@/lib/booking/card";

// One day of the party calendar, for the staff pages (needs the page's signed key).
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url), b = u.searchParams.get("b") ?? "", k = u.searchParams.get("k") ?? "", ds = u.searchParams.get("ds") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return fail("bad date");
  if (k !== (await linkKey("confirm", b)) && k !== (await linkKey("decline", b)) && k !== (await linkKey("file", b))) return fail("bad key", 403);
  return Response.json(await staffDay(db, store, ds, b), { headers: { "cache-control": "no-store" } });
}
