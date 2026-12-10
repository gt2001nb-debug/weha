import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";
import { googleConsentUrl } from "@/lib/google/auth";
import { sign } from "@/lib/auth/admin";
import { b64, safeNext } from "@/lib/auth/staff";

// Staff sign-in: Google sign-in (email only), must be the store account.
export async function GET(request: Request) {
  const store = await storeForHost(getDb(), request.headers.get("host"));
  if (!store) return new Response("Unknown store", { status: 404 });
  const url = new URL(request.url);
  // The page to return to (path + query, e.g. a signed file link) rides in the state as base64url.
  const next = safeNext(url.searchParams.get("next"));
  const state = `${store.id}.${Date.now()}.staffq~${b64(next)}`;
  return Response.redirect(googleConsentUrl(`${url.origin}/api/google/callback`, `${state}.${await sign(state)}`, store.settings.contact.email, true), 302);
}
