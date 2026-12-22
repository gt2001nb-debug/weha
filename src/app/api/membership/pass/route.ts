import { ctx, fail } from "@/lib/http";
import { answer } from "@/lib/membership/http";
import { customerPass } from "@/lib/membership/membership";

export async function GET(request: Request) {
  const { store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const q = new URL(request.url).searchParams;
  return answer("membership/pass", async () => ({ pass: await customerPass(store, q.get("t") ?? "", q.get("m")) }));
}
