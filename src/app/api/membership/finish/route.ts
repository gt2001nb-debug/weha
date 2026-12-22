import { ctx, fail } from "@/lib/http";
import { answer } from "@/lib/membership/http";
import { finishSignup } from "@/lib/membership/membership";

// Called by the pass page when Stripe sends the customer back after paying.
export async function POST(request: Request) {
  const { db, store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const { session_id } = (await request.json().catch(() => ({}))) as { session_id?: string };
  if (!session_id || !/^cs_[A-Za-z0-9_]+$/.test(session_id)) return fail("bad session");
  return answer("membership/finish", async () => {
    const r = await finishSignup(db, store, session_id, origin);
    return r.ok ? { url: r.url } : { ok: false, status: r.status };
  });
}
