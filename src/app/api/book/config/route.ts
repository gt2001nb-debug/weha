import { ctx, fail } from "@/lib/http";
import { cardTotalCents } from "@/lib/booking/quote";
import { stripeTestMode } from "@/lib/stripe";

// Public settings the booking page needs (no calendar id, no secrets).
export async function GET(request: Request) {
  const { store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const s = store.settings;
  const { calendarId: _c, formTemplateKey, ...booking } = s.booking;
  void _c;
  return Response.json(
    { name: s.contact.displayName, contact: s.contact, branding: s.branding, booking, hasTemplate: !!formTemplateKey, cardTotalCents: cardTotalCents(s.booking), test: stripeTestMode() },
    { headers: { "cache-control": "public, max-age=60" } },
  );
}
