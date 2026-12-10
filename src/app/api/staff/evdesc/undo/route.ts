import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { undo } from "@/lib/booking/legacy-run";

// Staff tool: put the original descriptions back (10 at a time).
export async function POST(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const b = (await request.json().catch(() => ({}))) as { cal?: string; ids?: string[] };
  return Response.json(await undo(db, store, b.cal === "test" ? "test" : "live", b.ids));
}
