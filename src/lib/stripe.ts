// Minimal Stripe REST client (fetch + form encoding; no SDK, works on any host).
import { getEnv } from "@/platform/env";

export function stripeKey() {
  const k = getEnv().STRIPE_SECRET_KEY;
  if (!k) throw new Error("Stripe is not set up yet (STRIPE_SECRET_KEY missing)");
  return k;
}
export const stripeTestMode = () => /^(sk|rk)_test_/.test(getEnv().STRIPE_SECRET_KEY ?? "");

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST", path: string, params?: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const init: RequestInit = { method, headers: { authorization: `Bearer ${stripeKey()}` } };
  if (idempotencyKey) (init.headers as Record<string, string>)["idempotency-key"] = idempotencyKey;
  if (params) {
    init.body = new URLSearchParams(params);
    (init.headers as Record<string, string>)["content-type"] = "application/x-www-form-urlencoded";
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
