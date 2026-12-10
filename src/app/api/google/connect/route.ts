import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";
import { googleConsentUrl } from "@/lib/google/auth";
import { sign } from "@/lib/auth/admin";

// Owner opens /api/google/connect, signs in as the store's Google account
// (weha@) and clicks Allow. Only that exact account is accepted in the callback,
// and the Google app is internal to the company, so no key is needed here.
export async function GET(request: Request) {
  const store = await storeForHost(getDb(), request.headers.get("host"));
  if (!store) return new Response("Unknown store", { status: 404 });
  const url = new URL(request.url);
  const state = `${store.id}.${Date.now()}`;
  return Response.redirect(
    googleConsentUrl(`${url.origin}/api/google/callback`, `${state}.${await sign(state)}`, store.settings.contact.email),
    302,
  );
}
