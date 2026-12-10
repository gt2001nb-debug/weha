import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { dryRun, convert, type Which } from "@/lib/booking/legacy-run";

// Staff tool: preview (GET) and convert (POST, a few events at a time) old party events to the new layout.
export async function GET(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const u = new URL(request.url), which = (u.searchParams.get("cal") === "test" ? "test" : "live") as Which;
  return Response.json(await dryRun(db, store, which, u.searchParams.get("from") ?? undefined, Math.min(120, Number(u.searchParams.get("days")) || 45)), { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const b = (await request.json().catch(() => ({}))) as { cal?: string; ids?: string[] };
  return Response.json(await convert(db, store, b.cal === "test" ? "test" : "live", (b.ids ?? []).filter((x) => typeof x === "string")));
}
