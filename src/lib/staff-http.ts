import { ctx } from "./http";
import { staffUser } from "./auth/staff";

// Request context for staff-only API routes (signed in as the store account).
export async function staffCtx(request: Request) {
  const c = await ctx(request);
  const user = c.store ? await staffUser(request, c.store) : null;
  return { ...c, user };
}

export const needLogin = () => Response.json({ ok: false, error: "login" }, { status: 401 });
