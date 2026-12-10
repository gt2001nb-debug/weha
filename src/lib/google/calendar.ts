// Google Calendar REST calls (plain fetch).
const BASE = "https://www.googleapis.com/calendar/v3/calendars/";

export type CalEvent = {
  id: string;
  summary?: string;
  description?: string;
  colorId?: string;
  created?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
};

async function call<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  if (res.status === 204) return undefined as T;
  const j = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Calendar ${res.status}: ${j.error?.message ?? "error"}`);
  return j;
}

export async function listEvents(token: string, cal: string, from: Date, to: Date): Promise<CalEvent[]> {
  const out: CalEvent[] = [];
  let page: string | undefined;
  for (let i = 0; i < 20; i++) {
    const p = new URLSearchParams({
      timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: "true", maxResults: "2500",
      fields: "items(id,summary,description,colorId,start,end,created),nextPageToken",
    });
    if (page) p.set("pageToken", page);
    const j = await call<{ items?: CalEvent[]; nextPageToken?: string }>(token, `${BASE}${encodeURIComponent(cal)}/events?${p}`);
    out.push(...(j.items ?? []));
    page = j.nextPageToken;
    if (!page) break;
  }
  return out;
}

export const getEvent = (token: string, cal: string, id: string) =>
  call<CalEvent>(token, `${BASE}${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`);

export const insertEvent = (token: string, cal: string, ev: Omit<CalEvent, "id">) =>
  call<CalEvent>(token, `${BASE}${encodeURIComponent(cal)}/events`, { method: "POST", body: JSON.stringify(ev) });

export const patchEvent = (token: string, cal: string, id: string, ev: Partial<CalEvent>) =>
  call<CalEvent>(token, `${BASE}${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(ev) });

export const deleteEvent = (token: string, cal: string, id: string) =>
  call<void>(token, `${BASE}${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, { method: "DELETE" });

export const isAllDay = (e: CalEvent) => !!e.start.date && !e.start.dateTime;
export const startMs = (e: CalEvent) => Date.parse(e.start.dateTime ?? e.start.date + "T00:00:00Z");
export const endMs = (e: CalEvent) => Date.parse(e.end.dateTime ?? e.end.date + "T00:00:00Z");
