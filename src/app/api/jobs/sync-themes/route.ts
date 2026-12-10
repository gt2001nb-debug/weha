import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";
import { syncThemes } from "@/lib/jobs/sync-themes";
import { getEnv } from "@/platform/env";

// Called by a scheduler (Cloudflare Cron today, Vercel Cron or any cron later).
export async function POST(request: Request) {
  const secret = getEnv().JOB_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Unauthorized", { status: 401 });
  const db = getDb();
  const store = await storeForHost(db, request.headers.get("host"));
  if (!store) return Response.json({ error: "unknown store" }, { status: 404 });
  try {
    return Response.json(await syncThemes(db, store));
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
