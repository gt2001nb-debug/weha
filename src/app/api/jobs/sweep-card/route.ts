import { ctx, fail } from "@/lib/http";
import { isAdmin } from "@/lib/auth/admin";
import { sweepCardBookings } from "@/lib/booking/card";
import { stripeKey } from "@/lib/stripe";

// Hourly: books paid sessions whose customer closed the page, expires unpaid ones.
export async function POST(request: Request) {
  if (!(await isAdmin(request))) return new Response("Unauthorized", { status: 401 });
  const { db, store, origin } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  try { stripeKey(); } catch { return Response.json({ skipped: "stripe not set up", remaining: 0 }); }
  return Response.json(await sweepCardBookings(db, store, origin));
}
