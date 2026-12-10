import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { finishInStore } from "@/lib/booking/instore";

export async function POST(request: Request) {
  const { db, store, user, origin } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const b = (await request.json().catch(() => ({}))) as { ref?: string; k?: string };
  try {
    return Response.json(await finishInStore(db, store, b.ref ?? "", b.k ?? "", origin));
  } catch (e) {
    const code = (e as { code?: string }).code;
    return fail(code ?? "server", code ? 400 : 500, code ? {} : { detail: String(e) });
  }
}
