import { ZodError } from "zod";
import { fail } from "@/lib/http";
import { stripeTestMode } from "@/lib/stripe";

/** Runs a membership route and turns errors into clean answers. */
export async function answer(name: string, run: () => Promise<Record<string, unknown>>) {
  try {
    return Response.json({ ok: true, ...(await run()) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ZodError) return fail("invalid", 400, { fields: e.issues.map((i) => i.path.join(".")) });
    const { code, message } = e as { code?: string; message: string };
    if (code === "not_found" || /^No such subscription/.test(message)) return fail("not_found", 404);
    if (code === "closed") return fail("closed", 403);
    if (code === "bad") return fail(message);
    console.log(name, String(e));
    // The real reason is shown only while testing.
    return fail("server", 500, stripeTestMode() ? { detail: message } : {});
  }
}
