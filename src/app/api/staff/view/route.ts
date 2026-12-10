import { ctx, fail } from "@/lib/http";
import { staffView } from "@/lib/booking/card";

// What the Confirm / Not available pages show.
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url), kind = u.searchParams.get("kind") === "decline" ? "decline" : "confirm";
  const v = await staffView(db, store, u.searchParams.get("b") ?? "", u.searchParams.get("k") ?? "", kind);
  if (!v.ok) return Response.json({ ok: false, msg: v.msg });
  return Response.json({ ok: true, info: v.info, draft: v.draft }, { headers: { "cache-control": "no-store" } });
}
