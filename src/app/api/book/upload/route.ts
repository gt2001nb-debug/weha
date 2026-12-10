import { ctx, fail } from "@/lib/http";
import { saveUpload } from "@/lib/booking/card";

// The booking page sends the filled reservation form and quote (PDFs made in the browser).
export async function PUT(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url);
  try {
    return Response.json(await saveUpload(db, store, u.searchParams.get("ref") ?? "", u.searchParams.get("k") ?? "", u.searchParams.get("kind") ?? "", await request.arrayBuffer()));
  } catch (e) {
    return fail(String((e as Error).message));
  }
}
