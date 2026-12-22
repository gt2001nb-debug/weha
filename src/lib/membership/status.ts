// What a Stripe subscription means at the front desk. Pure functions.
export type StripeSub = {
  id: string; status: string; livemode: boolean; created: number; customer: string;
  cancel_at_period_end: boolean; cancel_at: number | null; canceled_at: number | null; ended_at: number | null;
  current_period_end?: number; // older Stripe API versions keep it here, newer ones on the item
  metadata: Record<string, string>;
  items: { data: { quantity?: number; current_period_end?: number; price: { unit_amount: number; recurring: { interval: string } | null } }[] };
};
export type PassState = "active" | "ending" | "past_due" | "inactive";
export type PassStatus = {
  state: PassState;
  letIn: boolean;
  until: number | null; // paid through (active), last day (ending), grace ends (past_due), ended (inactive); unix seconds
};

export const periodEnd = (s: StripeSub) => s.items.data[0]?.current_period_end ?? s.current_period_end ?? null;

/**
 * `unpaidSince` is when the oldest unpaid renewal was billed. The current period can't
 * be used for the grace days: it keeps moving forward while a card is failing.
 */
export function passStatus(s: StripeSub, graceDays: number, unpaidSince: number | null, now = Date.now() / 1000): PassStatus {
  if (s.status === "active" || s.status === "trialing") {
    const end = s.cancel_at ?? (s.cancel_at_period_end ? periodEnd(s) : null);
    return end ? { state: "ending", letIn: now < end, until: end } : { state: "active", letIn: true, until: periodEnd(s) };
  }
  if (s.status === "past_due") {
    const graceEnd = unpaidSince === null ? null : unpaidSince + graceDays * 86400;
    return { state: "past_due", letIn: graceEnd !== null && now < graceEnd, until: graceEnd };
  }
  return { state: "inactive", letIn: false, until: s.ended_at ?? s.canceled_at ?? null };
}

/** Price for n children: tax is worked out on the whole amount, the way Stripe bills it. */
export function passPrice(m: { priceCents: number; taxPercent: number }, children: number) {
  const sub = m.priceCents * children;
  const tax = Math.round((sub * m.taxPercent) / 100);
  return { sub, tax, total: sub + tax };
}

/** US phone in Stripe's format, or null: "(860) 555-1234" -> "+18605551234". */
export function normPhone(v: string) {
  const d = v.replace(/\D/g, "");
  return d.length === 10 ? `+1${d}` : d.length === 11 && d[0] === "1" ? `+${d}` : null;
}
