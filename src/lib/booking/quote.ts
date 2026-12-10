// Price quote, shared by the booking page (browser) and the server. Pure functions.
import type { StoreSettings } from "../settings";

type B = Pick<StoreSettings["booking"], "packages" | "includedPizzas" | "extraAdultCents" | "extraPizzaCents" | "taxPercent" | "depositCents" | "cardFeePercent">;
export type QuoteInput = {
  packageCode: string;
  additionalKids?: number | string;
  additionalAdults?: number | string;
  cheesePizza?: number | string;
  pepperoniPizza?: number | string;
  /** Deposit actually received (in-store bookings may differ); default = the store deposit. */
  depositCents?: number;
};
export type QuoteLine = { name: string; note: string; qty: number; cents: number };

const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));

export function quote(b: B, q: QuoteInput) {
  const pk = b.packages.find((p) => p.code === q.packageCode) ?? b.packages[0];
  const lines: QuoteLine[] = [
    { name: `${pk.name} Package`, note: `Includes ${pk.includedKids} kids, ${pk.includedAdults} adults and ${b.includedPizzas} cheese pizzas`, qty: 1, cents: pk.priceCents },
  ];
  if (n(q.additionalKids)) lines.push({ name: `${pk.name} additional kids`, note: "", qty: n(q.additionalKids), cents: pk.extraChildCents });
  if (n(q.additionalAdults)) lines.push({ name: "Additional Adults", note: "", qty: n(q.additionalAdults), cents: b.extraAdultCents });
  if (n(q.cheesePizza)) lines.push({ name: "Extra cheese pizza", note: "", qty: n(q.cheesePizza), cents: b.extraPizzaCents });
  if (n(q.pepperoniPizza)) lines.push({ name: "Extra pepperoni pizza", note: "", qty: n(q.pepperoniPizza), cents: b.extraPizzaCents });
  const sub = lines.reduce((a, l) => a + l.qty * l.cents, 0);
  const tax = Math.round((sub * b.taxPercent) / 100);
  const dep = q.depositCents && q.depositCents > 0 ? q.depositCents : b.depositCents;
  return { pkg: pk, lines, sub, tax, total: sub + tax, dep, balance: sub + tax - dep };
}

export function cardTotalCents(b: B) {
  return Math.round(b.depositCents * (1 + b.cardFeePercent / 100));
}

export function money(cents: number) {
  return "$" + (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
