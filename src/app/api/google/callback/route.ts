import { getDb } from "@/lib/db/client";
import { storeConnections } from "@/lib/db/schema";
import { exchangeCode } from "@/lib/google/auth";
import { sign } from "@/lib/auth/admin";

const page = (msg: string, status = 200) =>
  new Response(`<!doctype html><meta name=viewport content="width=device-width"><body style="font:18px system-ui;padding:40px;text-align:center">${msg}</body>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const [storeId, ts, sig] = (url.searchParams.get("state") ?? "").split(".");
  if (!storeId || !ts || sig !== (await sign(`${storeId}.${ts}`)) || Date.now() - Number(ts) > 15 * 60_000)
    return page("This link expired. Please start again.", 400);
  const code = url.searchParams.get("code");
  if (!code) return page(`Google did not connect (${url.searchParams.get("error") ?? "no code"}).`, 400);

  const t = await exchangeCode(code, `${url.origin}/api/google/callback`);
  if (!t.refresh_token) return page(`Google did not return a long-term key (${t.error ?? "none"}). Please try again.`, 400);
  let account: string | null = null;
  try { account = JSON.parse(atob(t.id_token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? null; } catch {}

  const values = { storeId, provider: "google", account, scopes: t.scope ?? null, refreshToken: t.refresh_token, updatedAt: new Date() };
  await getDb().insert(storeConnections).values(values)
    .onConflictDoUpdate({ target: [storeConnections.storeId, storeConnections.provider], set: values });
  return page(`Google connected${account ? ` as <b>${account}</b>` : ""}. You can close this page.`);
}
