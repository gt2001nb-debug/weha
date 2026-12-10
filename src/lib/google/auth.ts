import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { storeConnections } from "../db/schema";
import { getEnv } from "@/platform/env";

// Scopes asked for once; later steps (calendar, email) reuse the same connection.
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/gmail.send",
];

function client() {
  const e = getEnv();
  if (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET) throw new Error("Google client is not configured");
  return { id: e.GOOGLE_CLIENT_ID, secret: e.GOOGLE_CLIENT_SECRET };
}

export function googleConsentUrl(redirectUri: string, state: string, loginHint?: string, signInOnly = false) {
  const p = new URLSearchParams({
    client_id: client().id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: signInOnly ? "openid email" : GOOGLE_SCOPES.join(" "),
    state,
  });
  if (!signInOnly) { p.set("access_type", "offline"); p.set("prompt", "consent"); p.set("include_granted_scopes", "true"); }
  if (loginHint) p.set("login_hint", loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  return (await res.json()) as {
    access_token?: string; refresh_token?: string; id_token?: string; scope?: string; error?: string;
  };
}

export async function exchangeCode(code: string, redirectUri: string) {
  const c = client();
  return tokenRequest({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri, grant_type: "authorization_code" });
}

// Access token for the store's Google account from its saved refresh token.
export async function googleAccessToken(db: Db, storeId: string, provider = "google"): Promise<string> {
  const c = client();
  const row = (
    await db.select().from(storeConnections)
      .where(and(eq(storeConnections.storeId, storeId), eq(storeConnections.provider, provider))).limit(1)
  )[0];
  const refresh = row?.refreshToken ?? (provider === "google" ? getEnv().GOOGLE_REFRESH_TOKEN : undefined);
  if (!refresh) throw new Error(`Google account is not connected yet (${provider})`);
  const j = await tokenRequest({ client_id: c.id, client_secret: c.secret, refresh_token: refresh, grant_type: "refresh_token" });
  if (!j.access_token) throw new Error(`Google token error: ${j.error ?? "unknown"}`);
  return j.access_token;
}
