import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { saveInStoreUpload } from "@/lib/booking/instore";

export async function PUT(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const u = new URL(request.url);
  try {
    return Response.json(await saveInStoreUpload(db, store, u.searchParams.get("ref") ?? "", u.searchParams.get("k") ?? "", u.searchParams.get("kind") ?? "",
      request.headers.get("content-type") ?? "", await request.arrayBuffer()));
  } catch (e) {
    return fail((e as { code?: string }).code ?? "server", 400);
  }
}
