import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { startInStore } from "@/lib/booking/instore";

export async function POST(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  try {
    const body = (await request.json()) as { form: unknown; pay: unknown };
    return Response.json({ ok: true, ...(await startInStore(db, store, body, user)) });
  } catch (e) {
    const code = (e as { code?: string }).code;
    return fail(code ?? "server", code ? 400 : 500, code ? {} : { detail: String(e) });
  }
}
