import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { answer } from "@/lib/membership/http";
import { checkIn, listPasses, readToken } from "@/lib/membership/membership";

// { q } = a scanned QR (checks in) or typed words (searches). { id } = a pass picked from the search.
export async function POST(request: Request) {
  const { db, store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const { q = "", id } = (await request.json().catch(() => ({}))) as { q?: string; id?: string };
  return answer("staff/membership/check", async () => {
    const pass = id ?? (await readToken(String(q)));
    if (pass) return { result: await checkIn(db, store, pass, user) };
    // Looks like a pass code but the signature is wrong: made up, or read badly.
    if (/^sub_/i.test(String(q).trim())) return { ok: false, error: "not_found" };
    if (String(q).trim().length < 3) return { ok: false, error: "short" };
    return { ...(await listPasses(store, String(q))) };
  });
}
