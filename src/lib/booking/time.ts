// Store-time-zone helpers (no libraries; works on any JS host).

function parts(t: number, tz: string) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short",
  }).formatToParts(new Date(t));
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? "";
  return { y: +g("year"), m: +g("month"), d: +g("day"), h: +g("hour"), mi: +g("minute"), s: +g("second"), wd: g("weekday") };
}

function offsetMs(t: number, tz: string) {
  const p = parts(t, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000;
}

/** "2027-03-06" + "12:30" in the store's zone -> instant. */
export function zoned(ds: string, hhmm: string, tz: string): Date {
  const [y, m, d] = ds.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - offsetMs(guess, tz);
  const o2 = offsetMs(t, tz);
  if (guess - o2 !== t) t = guess - o2;
  return new Date(t);
}

/** Instant -> "YYYY-MM-DD" in the store's zone. */
export function ymd(t: Date | number, tz: string) {
  const p = parts(+t, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** "YYYY-MM-DD" plus n calendar days. */
export function addDays(ds: string, n: number) {
  const [y, m, d] = ds.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" plus n months (same rule as JS setMonth). */
export function addMonths(ds: string, n: number) {
  const [y, m, d] = ds.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, d)).toISOString().slice(0, 10);
}

/** "10:00" + minutes -> "12:00". */
export function addMinutes(hhmm: string, min: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = h * 60 + m + min;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** "03/06/2027" */
export function usDate(ds: string) {
  const [y, m, d] = ds.split("-");
  return `${m}/${d}/${y}`;
}

/** "Saturday, March 6, 2027" */
export function longDate(ds: string) {
  const [y, m, d] = ds.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

/** "10:00" -> "10:00am", "15:00" -> "3:00pm" */
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** Day of year 1-366 for "YYYY-MM-DD". */
export function dayOfYear(ds: string) {
  const [y, m, d] = ds.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}

export function nowParts(tz: string) {
  const t = Date.now();
  const p = parts(t, tz);
  return { ...p, ds: ymd(t, tz) };
}

/** Calendar days from today (in the store's zone) to "YYYY-MM-DD". */
export function daysUntil(ds: string, tz: string, now = Date.now()) {
  return Math.round((Date.parse(ds) - Date.parse(ymd(now, tz))) / 86400000);
}
