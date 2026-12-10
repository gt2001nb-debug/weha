import { getDb } from "@/lib/db/client";
import { jobRuns } from "@/lib/db/schema";
import { storeForHost } from "@/lib/store";
import { syncThemes } from "@/lib/jobs/sync-themes";
import { isAdmin } from "@/lib/auth/admin";

// Called by a scheduler (Cloudflare Cron today, Vercel Cron or any cron later).
export async function POST(request: Request) {
  if (!(await isAdmin(request))) return new Response("Unauthorized", { status: 401 });
  const db = getDb();
  const store = await storeForHost(db, request.headers.get("host"));
  if (!store) return Response.json({ error: "unknown store" }, { status: 404 });
  try {
    return Response.json(await syncThemes(db, store));
  } catch (e) {
    await db.insert(jobRuns).values({ storeId: store.id, job: "sync-themes", status: "error", detail: { error: String(e) }, finishedAt: new Date() }).catch(() => {});
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
