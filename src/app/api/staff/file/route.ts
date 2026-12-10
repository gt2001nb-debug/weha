import { ctx, fail } from "@/lib/http";
import { findByCode, linkKey } from "@/lib/booking/card";
import type { BookingDetails } from "@/lib/booking/types";
import { getObject } from "@/lib/storage";
import { staffUser } from "@/lib/auth/staff";

// Booking files (form, quote, signatures) for staff: signed link AND staff sign-in
// (store Google account, 180-day cookie), so a forwarded link alone opens nothing.
export async function GET(request: Request) {
  const { db, store } = await ctx(request);
  if (!store) return fail("unknown store", 404);
  const u = new URL(request.url), b = u.searchParams.get("b") ?? "", f = u.searchParams.get("f") ?? "";
  if (u.searchParams.get("k") !== (await linkKey("file", b))) return fail("bad key", 403);
  if (!(await staffUser(request, store))) {
    if (f === "list") return Response.json({ ok: false, error: "login" }, { status: 401 });
    return Response.redirect(`${u.origin}/api/staff/login?next=${encodeURIComponent(u.pathname + u.search)}`, 302);
  }
  const row = await findByCode(db, store, b);
  const files = (row?.details as BookingDetails | undefined)?.files;
  if (f === "list") {
    const out: { f: string; label: string }[] = [];
    if (files?.form) out.push({ f: "form", label: "Reservation form (PDF)" });
    if (files?.quote) out.push({ f: "quote", label: "Price quote (PDF)" });
    if (files?.receipt) out.push({ f: "receipt", label: (row?.details as BookingDetails).pay?.method === "zelle" ? "Zelle screenshot" : "Cash receipt" });
    (files?.extra ?? []).forEach((_, i) => out.push({ f: `extra${i + 1}`, label: `Extra document ${i + 1}` }));
    if (files?.sig1) out.push({ f: "sig1", label: "Signature - form" });
    if (files?.sig2) out.push({ f: "sig2", label: "Signature - deposit non-refundable" });
    return Response.json({ ok: true, files: out }, { headers: { "cache-control": "private, no-store" } });
  }
  const ex = /^extra(\d)$/.exec(f);
  const key = ex ? files?.extra?.[Number(ex[1]) - 1] : ["form", "quote", "sig1", "sig2", "receipt"].includes(f) ? files?.[f as "form"] : undefined;
  if (!key) return fail("not found", 404);
  const res = await getObject(key);
  if (!res.ok) return fail("not found", 404);
  const label = f === "quote" ? "Quote" : f === "form" ? "Reservation Form" : f === "receipt" ? "Receipt" : ex ? `Extra doc ${ex[1]}` : "Signature";
  const name = `${label} - ${b}.${key.split(".").pop()}`;
  return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" } });
}
