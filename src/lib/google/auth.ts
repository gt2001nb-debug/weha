import { getEnv } from "@/platform/env";

// Access token for the store's Google account (weha@) from a stored refresh token.
// Plain HTTPS, no Google SDK, so it runs on any host.
export async function googleAccessToken(): Promise<string> {
  const e = getEnv();
  if (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET || !e.GOOGLE_REFRESH_TOKEN)
    throw new Error("Google access is not configured");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: e.GOOGLE_CLIENT_ID,
      client_secret: e.GOOGLE_CLIENT_SECRET,
      refresh_token: e.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  const j = (await res.json()) as { access_token?: string; error?: string };
  if (!j.access_token) throw new Error(`Google token error: ${j.error ?? res.status}`);
  return j.access_token;
}
