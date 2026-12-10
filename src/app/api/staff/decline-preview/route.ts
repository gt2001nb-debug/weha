import { ctx, fail } from "@/lib/http";
import { declinePreview } from "@/lib/booking/card";

export async function POST(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const b = (await request.json().catch(() => ({}))) as Record<string, string>;
  return Response.json(await declinePreview(db, store, b.b ?? "", b.k ?? "", b.alt ?? ""));
}
