import { getDb } from "@/lib/db/client";
import { storeForHost } from "@/lib/store";
import { googleConsentUrl } from "@/lib/google/auth";
import { isAdmin, sign } from "@/lib/auth/admin";

// Owner opens /api/google/connect?key=<JOB_SECRET>, signs in as the store's
// Google account and clicks Allow. The callback saves the connection.
export async function GET(request: Request) {
  if (!isAdmin(request)) return new Response("Not allowed", { status: 403 });
  const store = await storeForHost(getDb(), request.headers.get("host"));
  if (!store) return new Response("Unknown store", { status: 404 });
  const url = new URL(request.url);
  const state = `${store.id}.${Date.now()}`;
  const redirect = `${url.origin}/api/google/callback`;
  return Response.redirect(googleConsentUrl(redirect, `${state}.${await sign(state)}`, store.settings.contact.email), 302);
}
