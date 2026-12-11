// Read-only access to a Google Sheet with the store's Google token (drive.readonly scope).
// Tries the Sheets API first; if that API is not switched on for the OAuth project,
// falls back to the sheet's CSV export (same token, no extra API).

export async function findSpreadsheets(token: string, nameContains: string): Promise<{ id: string; name: string }[]> {
  const q = `name contains '${nameContains.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const params = new URLSearchParams({ q, fields: "files(id,name)", orderBy: "modifiedTime desc", pageSize: "10" });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Drive search: ${res.status}`);
  return ((await res.json()) as { files: { id: string; name: string }[] }).files;
}

/** All cells of one tab as text. Dates come back as "YYYY-MM-DD..." when the API is used. */
export async function readTab(token: string, id: string, tab: string): Promise<string[][] | null> {
  const p = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER" });
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(tab)}?${p}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.ok) {
    const j = (await res.json()) as { values?: unknown[][] };
    return (j.values ?? []).map((r) => r.map((c) => (typeof c === "number" ? `#${c}` : String(c ?? ""))));
  }
  if (res.status === 400 || res.status === 404) return null; // no such tab
  const csv = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!csv.ok) return null;
  return parseCsv(await csv.text());
}

export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out;
}

/**
 * A sheet cell holding a date/time -> "YYYY-MM-DD" (the sheet's own day).
 * Accepts a serial number ("#46365.68" from readTab), "12/10/2026 16:48:11" or ISO text.
 */
export function cellDay(v: string): string | undefined {
  if (!v) return undefined;
  if (v.startsWith("#")) {
    const n = Number(v.slice(1));
    if (!Number.isFinite(n) || n < 30000) return undefined;
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86_400_000).toISOString().slice(0, 10);
  }
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return undefined;
}
