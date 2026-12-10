import { getEnv } from "@/platform/env";

// Owner-only actions (connect Google, run a job by hand) need the JOB_SECRET,
// sent as "Authorization: Bearer <secret>" or ?key=<secret>.
export function isAdmin(request: Request) {
  const secret = getEnv().JOB_SECRET;
  if (!secret || secret.length < 16) return false;
  const url = new URL(request.url);
  return request.headers.get("authorization") === `Bearer ${secret}` || url.searchParams.get("key") === secret;
}

// Signs a short value (OAuth state) with the JOB_SECRET.
export async function sign(value: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(getEnv().JOB_SECRET ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
}
