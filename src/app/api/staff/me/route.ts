import { ctx, fail } from "@/lib/http";
import { staffUser, STAFF_COOKIE } from "@/lib/auth/staff";

// Who is signed in on this device (staff pages). No secrets returned.
export async function GET(request: Request) {
  const { store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const has = (request.headers.get("cookie") ?? "").includes(`${STAFF_COOKIE}=`);
  return Response.json({ user: await staffUser(request, store), cookie: has }, { headers: { "cache-control": "no-store" } });
}
