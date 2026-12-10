import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";
import { googleConsentUrl } from "@/lib/google/auth";
import { sign } from "@/lib/auth/admin";

// Staff sign-in: Google sign-in (email only), must be the store account.
export async function GET(request: Request) {
  const store = await storeForHost(getDb(), request.headers.get("host"));
  if (!store) return new Response("Unknown store", { status: 404 });
  const url = new URL(request.url);
  const next = (url.searchParams.get("next") ?? "/staff/book").replace(/[^A-Za-z0-9/_-]/g, "");
  const state = `${store.id}.${Date.now()}.staff~${next.replace(/\//g, "~")}`;
  return Response.redirect(googleConsentUrl(`${url.origin}/api/google/callback`, `${state}.${await sign(state)}`, store.settings.contact.email, true), 302);
}
