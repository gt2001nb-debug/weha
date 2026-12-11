// PROGRESS step lines with dates (shared by new bookings, old events and the hourly job).
import { addDays, ymd } from "./time";

export const md = (ds: string) => `${Number(ds.slice(5, 7))}/${Number(ds.slice(8, 10))}`;
const at = (day?: string) => (day ? `${md(day)} ` : "");

export type GuestState = { partyDay: string; closed: boolean; closeLabel: string };

export function letterLine(sent: boolean, day: string | undefined, g: GuestState) {
  return sent ? `✓ ${at(day)}Guest list letter sent`
    : g.closed ? "○ Guest list letter not sent (link closed)"
      : `○ Guest list letter (goes out about ${md(addDays(g.partyDay, -14))})`;
}

export function submittedLine(submitted: boolean, day: string | undefined, g: GuestState) {
  return submitted ? `✓ ${at(day)}Guest list submitted`
    : g.closed ? `○ Guest list not submitted (link closed ${g.closeLabel})`
      : `○ Guest list submitted (due ${md(addDays(g.partyDay, -7))}, link closes ${g.closeLabel})`;
}

export function guestState(start: Date, tz: string, now = new Date()): GuestState {
  const close = new Date(start.getTime() - 48 * 3600_000);
  const hm = close.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).replace(":00", "");
  return { partyDay: ymd(start, tz), closed: close.getTime() <= now.getTime(), closeLabel: `${md(ymd(close, tz))} ${hm}` };
}

/** "✓ 12/5 Guest list..." -> "2026-12-05" (year: the last M/D on or before the party). */
export function lineDay(line: string, partyDay: string): string | undefined {
  const m = /^✓\s+(\d{1,2})\/(\d{1,2})\s/.exec(line);
  if (!m) return undefined;
  let y = Number(partyDay.slice(0, 4));
  const ds = (yy: number) => `${yy}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  if (ds(y) > partyDay) y--;
  return ds(y);
}
