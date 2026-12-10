import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";

// Store for this request (picked by hostname) plus the database.
export async function ctx(request: Request) {
  const db = getDb();
  const store = await storeForHost(db, request.headers.get("host") ?? new URL(request.url).host);
  return { db, store, origin: new URL(request.url).origin };
}

export const fail = (msg: string, status = 400, extra: Record<string, unknown> = {}) =>
  Response.json({ ok: false, error: msg, ...extra }, { status });
