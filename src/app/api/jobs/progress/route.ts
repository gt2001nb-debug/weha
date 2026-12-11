import { ctx, fail } from "@/lib/http";
import { isAdmin } from "@/lib/auth/admin";
import { tickProgress } from "@/lib/booking/progress";
import { linksFor } from "@/lib/booking/card";

// Hourly: dates and ticks on the PROGRESS steps of party calendar events (see progress.ts).
export async function POST(request: Request) {
  if (!(await isAdmin(request))) return new Response("Unauthorized", { status: 401 });
  const { db, store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  try {
    return Response.json(await tickProgress(db, store, origin, linksFor));
  } catch (e) {
    return Response.json({ error: String(e).slice(0, 300), remaining: 0 }, { status: 500 });
  }
}
