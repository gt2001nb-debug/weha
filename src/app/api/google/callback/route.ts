import { getDb } from "@/lib/db/client";
import { storeConnections, stores } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { exchangeCode } from "@/lib/google/auth";
import { sign } from "@/lib/auth/admin";
import { staffAccounts, staffCookie, unb64, safeNext } from "@/lib/auth/staff";

const page = (msg: string, status = 200) =>
  new Response(`<!doctype html><meta name=viewport content="width=device-width"><body style="font:18px system-ui;padding:40px;text-align:center">${msg}</body>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parts = (url.searchParams.get("state") ?? "").split(".");
  // Old form: store.ts.sig; new form: store.ts.provider.sig
  const [storeId, ts] = parts, sig = parts[parts.length - 1];
  const provider = parts.length === 4 ? parts[2] : "google";
  let staffNext: string | null = null;
  if (provider.startsWith("staffq~")) { try { staffNext = safeNext(unb64(provider.slice(7))); } catch { staffNext = "/staff/book"; } }
  else if (provider.startsWith("staff~")) staffNext = provider.slice(6).replace(/~/g, "/");
  if (!storeId || !ts || (!staffNext && !["google", "google-test"].includes(provider)) || sig !== (await sign(parts.slice(0, -1).join("."))) || Date.now() - Number(ts) > 15 * 60_000)
    return page("This link expired. Please start again.", 400);
  const code = url.searchParams.get("code");
  if (!code) return page(`Google did not connect (${url.searchParams.get("error") ?? "no code"}).`, 400);

  const t = await exchangeCode(code, `${url.origin}/api/google/callback`);
  if (staffNext !== null) {
    let email = "";
    try { email = JSON.parse(atob(t.id_token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? ""; } catch {}
    const st = (await getDb().select().from(stores).where(eq(stores.id, storeId)).limit(1))[0];
    if (!st || !staffAccounts(st).includes(email.toLowerCase()))
      return page(`Staff pages need the store's Google account (<b>${st?.settings.contact.email ?? ""}</b>). You signed in as ${email || "an unknown account"}.<br><br><a href="/api/staff/login?next=${encodeURIComponent(staffNext)}">Try again</a>`, 403);
    return new Response(null, { status: 302, headers: { location: safeNext(staffNext), "set-cookie": await staffCookie(st, email) } });
  }
  if (!t.refresh_token) return page(`Google did not return a long-term key (${t.error ?? "none"}). Please try again.`, 400);
  let account: string | null = null;
  try { account = JSON.parse(atob(t.id_token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? null; } catch {}

  const db = getDb();
  const store = (await db.select().from(stores).where(eq(stores.id, storeId)).limit(1))[0];
  const expected = (provider === "google-test" ? store?.settings.booking.test?.account : store?.settings.contact.email)?.toLowerCase();
  if (!account || account.toLowerCase() !== expected)
    return page(`Please sign in as <b>${expected}</b> (you used ${account ?? "an unknown account"}). Nothing was saved.`, 403);

  const values = { storeId, provider, account, scopes: t.scope ?? null, refreshToken: t.refresh_token, updatedAt: new Date() };
  await db.insert(storeConnections).values(values)
    .onConflictDoUpdate({ target: [storeConnections.storeId, storeConnections.provider], set: values });
  return page(`Google connected${account ? ` as <b>${account}</b>` : ""}${provider === "google-test" ? " (test account)" : ""}. You can close this page.`);
}
