import { ctx, fail } from "@/lib/http";
import { findByCode, linkKey } from "@/lib/booking/card";
import type { BookingDetails } from "@/lib/booking/types";
import { getObject } from "@/lib/storage";

// Booking files (form, quote, signatures) for staff, behind a signed link.
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url), b = u.searchParams.get("b") ?? "", f = u.searchParams.get("f") ?? "";
  if (u.searchParams.get("k") !== (await linkKey("file", b))) return fail("bad key", 403);
  const row = await findByCode(db, store, b);
  const key = (row?.details as BookingDetails | undefined)?.files?.[f as "form"];
  if (!key) return fail("not found", 404);
  const res = await getObject(key);
  if (!res.ok) return fail("not found", 404);
  const name = `${f === "quote" ? "Quote" : f === "form" ? "Reservation Form" : "Signature"} - ${b}.${key.split(".").pop()}`;
  return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" } });
}
