// Staff sign-in for the in-store pages (iPad): "Sign in with Google" as the store
// account (e.g. weha@). Same rule as the old Apps Script page, which only showed the
// staff form to the store account. After sign-in a signed cookie keeps the device
// signed in for 180 days.
import type { Store } from "../store";
import { sign } from "./admin";

export const STAFF_COOKIE = "staff";
export const b64 = (t: string) => btoa(t).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
export const unb64 = (t: string) => atob(t.replace(/-/g, "+").replace(/_/g, "/"));
const DAYS = 180;

export function staffAccounts(store: Store) {
  const s = store.settings;
  return [s.contact.email, s.booking.test?.account].filter(Boolean).map((x) => x!.toLowerCase());
}

export async function staffCookie(store: Store, email: string) {
  const exp = Date.now() + DAYS * 864e5;
  const v = `${store.id}.${exp}.${b64(email.toLowerCase())}`;
  return `${STAFF_COOKIE}=${v}.${await sign(`staff:${v}`)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

/** The signed-in staff account for this request, or null. */
export async function staffUser(request: Request, store: Store) {
  const raw = (request.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${STAFF_COOKIE}=`))?.slice(STAFF_COOKIE.length + 1);
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const [sid, exp, em, sig] = parts, v = `${sid}.${exp}.${em}`;
  if (sid !== store.id || Number(exp) < Date.now() || sig !== (await sign(`staff:${v}`))) return null;
  let email = "";
  try { email = unb64(em); } catch { return null; }
  return staffAccounts(store).includes(email) ? email : null;
}

/** Where to go after sign-in: a same-site path (query kept), else the default. */
export function safeNext(next: string | null | undefined, dflt = "/staff/book") {
  const n = (next ?? "").trim();
  return n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : dflt;
}
