import { getEnv } from "@/platform/env";

async function hmac(keyText: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(keyText), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
}

// Owner/scheduler key. Uses JOB_SECRET if set; otherwise it is derived from the
// Google client secret, so only one secret has to be stored.
export async function jobKey(): Promise<string | null> {
  const e = getEnv();
  if (e.JOB_SECRET && e.JOB_SECRET.length >= 16) return e.JOB_SECRET;
  if (e.GOOGLE_CLIENT_SECRET) return hmac(e.GOOGLE_CLIENT_SECRET, "weha-job-key-v1");
  return null;
}

// Jobs and owner actions need "Authorization: Bearer <key>" or ?key=<key>.
export async function isAdmin(request: Request) {
  const key = await jobKey();
  if (!key) return false;
  const url = new URL(request.url);
  return request.headers.get("authorization") === `Bearer ${key}` || url.searchParams.get("key") === key;
}

// Signs a short value (OAuth state).
export async function sign(value: string) {
  return hmac((await jobKey()) ?? "", value);
}
