import { ZodError } from "zod";
import { ctx, fail } from "@/lib/http";
import { startCardBooking } from "@/lib/booking/card";

export async function POST(request: Request) {
  const { db, store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  try {
    return Response.json({ ok: true, ...(await startCardBooking(db, store, await request.json(), origin)) });
  } catch (e) {
    if (e instanceof ZodError) return fail("invalid", 400, { fields: e.issues.map((i) => i.path.join(".")) });
    const code = (e as { code?: string }).code;
    if (code && code !== "bad") return fail(code, 409);
    console.log("book/start", String(e));
    return fail(code ? String((e as Error).message) : "server", code ? 400 : 500);
  }
}
