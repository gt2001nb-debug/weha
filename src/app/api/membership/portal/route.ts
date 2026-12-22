import { ctx, fail } from "@/lib/http";
import { answer } from "@/lib/membership/http";
import { portalUrl } from "@/lib/membership/membership";

export async function POST(request: Request) {
  const { store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const { t, m } = (await request.json().catch(() => ({}))) as { t?: string; m?: string };
  return answer("membership/portal", async () => ({ url: await portalUrl(store, String(t ?? ""), String(m ?? ""), origin) }));
}
