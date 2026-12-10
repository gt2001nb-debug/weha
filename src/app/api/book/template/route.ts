import { ctx, fail } from "@/lib/http";
import { getObject } from "@/lib/storage";

// The store's fillable reservation form (filled in the customer's browser).
export async function GET(request: Request) {
  const { store } = await ctx(request);
  const key = store?.settings.booking.formTemplateKey;
  if (!key) return fail("no template", 404);
  const res = await getObject(key);
  if (!res.ok) return fail("no template", 404);
  return new Response(res.body, { headers: { "content-type": "application/pdf", "cache-control": "public, max-age=3600" } });
}
