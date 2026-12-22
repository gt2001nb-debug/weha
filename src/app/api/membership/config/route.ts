import { ctx, fail } from "@/lib/http";
import { membershipOf } from "@/lib/membership/membership";
import { stripeTestMode } from "@/lib/stripe";

// Public details the sign-up page shows.
export async function GET(request: Request) {
  const { store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const { contact, branding, timeZone, sites, membership } = store.settings;
  let open = true;
  try { membershipOf(store); } catch { open = false; }
  return Response.json({ ok: true, open, contact, branding, timeZone, sites, membership, test: stripeTestMode() }, { headers: { "cache-control": "public, max-age=60" } });
}
