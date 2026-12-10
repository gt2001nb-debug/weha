import { and, eq } from "drizzle-orm";
import { ctx, fail } from "@/lib/http";
import { isAdmin } from "@/lib/auth/admin";
import { evdescBackup } from "@/lib/db/schema";
import { googleAccessToken } from "@/lib/google/auth";
import { patchEvent } from "@/lib/google/calendar";

// Undo: put the original calendar descriptions back, a few at a time.
// POST ?calendar=<calendar id>&provider=google|google-test
export async function POST(request: Request) {
  if (!(await isAdmin(request))) return new Response("Unauthorized", { status: 401 });
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url), cal = u.searchParams.get("calendar") ?? "", provider = u.searchParams.get("provider") ?? "google";
  if (!cal) return fail("calendar missing");
  const token = await googleAccessToken(db, store.id, provider);
  const rows = await db.select().from(evdescBackup).where(and(eq(evdescBackup.storeId, store.id), eq(evdescBackup.calendarId, cal))).limit(10);
  let restored = 0;
  const errors: string[] = [];
  for (const r of rows) {
    try {
      await patchEvent(token, cal, r.eventId, { description: r.original });
    } catch (e) { errors.push(`${r.eventId}: ${e}`); }
    await db.delete(evdescBackup).where(and(eq(evdescBackup.calendarId, cal), eq(evdescBackup.eventId, r.eventId)));
    restored++;
  }
  return Response.json({ restored, errors, remaining: rows.length === 10 ? 1 : 0 });
}
