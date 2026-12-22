// Minimal Stripe REST client (fetch + form encoding; no SDK, works on any host).
import { getEnv } from "@/platform/env";

export function stripeKey() {
  const k = getEnv().STRIPE_SECRET_KEY;
  if (!k) throw new Error("Stripe is not set up yet (STRIPE_SECRET_KEY missing)");
  return k;
}
export const stripeTestMode = () => /^(sk|rk)_test_/.test(getEnv().STRIPE_SECRET_KEY ?? "");

/** The publishable key, only when it is the same mode (test or live) as the secret key. */
export function stripePublishableKey() {
  const k = getEnv().STRIPE_PUBLISHABLE_KEY ?? "";
  return k.startsWith(stripeTestMode() ? "pk_test_" : "pk_live_") ? k : null;
}

/** Extra headers: `idempotencyKey` for safe repeats, `version` to pin a Stripe API version. */
type Opts = { idempotencyKey?: string; version?: string };

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST", path: string, params?: Record<string, string>, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${stripeKey()}` };
  if (opts.idempotencyKey) headers["idempotency-key"] = opts.idempotencyKey;
  if (opts.version) headers["stripe-version"] = opts.version;
  const init: RequestInit = { method, headers };
  if (params) {
    init.body = new URLSearchParams(params);
    headers["content-type"] = "application/x-www-form-urlencoded";
  }
  const res = await fetch(`https://api.stripe.com/v1/${path}`, init);
  const j = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(j.error?.message ?? `Stripe ${res.status}`);
  return j;
}

export type CheckoutSession = {
  id: string; url?: string; status: string; payment_status: string; amount_total: number;
  client_reference_id?: string; payment_intent?: string | null; livemode: boolean;
};
