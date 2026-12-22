import { ctx, fail } from "@/lib/http";
import { answer } from "@/lib/membership/http";
import { startSignup } from "@/lib/membership/membership";

export async function POST(request: Request) {
  const { store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  return answer("membership/start", async () => startSignup(store, await request.json().catch(() => ({})), origin));
}
