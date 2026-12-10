import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";
import { googleConsentUrl } from "@/lib/google/auth";
import { sign } from "@/lib/auth/admin";

// Owner opens /api/google/connect, signs in as the store's Google account
// (weha@) and clicks Allow. Only that exact account is accepted in the callback,
// and the Google app is internal to the company, so no key is needed here.
// /api/google/connect?for=test connects the store's TEST account instead (used
// while Stripe is on a test/sandbox key).
export async function GET(request: Request) {
  const store = await storeForHost(getDb(), request.headers.get("host"));
  if (!store) return new Response("Unknown store", { status: 404 });
  const url = new URL(request.url);
  const test = url.searchParams.get("for") === "test";
  if (test && !store.settings.booking.test) return new Response("No test account set for this store", { status: 400 });
  const provider = test ? "google-test" : "google";
  const state = `${store.id}.${Date.now()}.${provider}`;
  const hint = test ? store.settings.booking.test!.account : store.settings.contact.email;
  return Response.redirect(googleConsentUrl(`${url.origin}/api/google/callback`, `${state}.${await sign(state)}`, hint), 302);
}
