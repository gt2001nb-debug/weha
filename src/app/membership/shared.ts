import type { StoreSettings } from "@/lib/settings";
import type { PassState } from "@/lib/membership/status";

export type Config = {
  open: boolean; test: boolean; timeZone: string; contact: StoreSettings["contact"]; branding: StoreSettings["branding"];
  sites: StoreSettings["sites"];
  membership: NonNullable<StoreSettings["membership"]>;
};
export type Pass = {
  name: string; children: string; count: number; adults: number; parent: string; interval: string; total: string;
  state: PassState; letIn: boolean; until: number | null; test?: boolean; canManage?: boolean;
};

/** Loads the page's settings. `side` = who the page is for; opened on the other address, it moves to the right one. */
export async function getConfig(side: "customer" | "staff"): Promise<Config> {
  const c = (await (await fetch("/api/membership/config")).json()) as Config;
  const other = c.sites?.[side === "staff" ? "customer" : "staff"];
  if (c.sites && location.hostname === other) location.replace(`https://${c.sites[side]}${location.pathname}${location.search}`);
  const s = document.documentElement.style, k = c.branding.colors;
  s.setProperty("--c-primary", k.primary); s.setProperty("--c-text", k.text); s.setProperty("--c-header", k.header); s.setProperty("--c-bg", k.background);
  return c;
}
export const post = async (url: string, body: unknown) =>
  (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();

/** Date and time in the store's zone; the time matters while passes renew daily. */
export const when = (unix: number | null, tz = "America/New_York") =>
  unix ? new Date(unix * 1000).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
export const LABEL: Record<PassState, string> = { active: "Active", ending: "Active, cancelled", past_due: "Payment past due", inactive: "Not active" };
