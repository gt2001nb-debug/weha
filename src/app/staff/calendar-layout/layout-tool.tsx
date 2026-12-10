"use client";
import { useEffect, useState } from "react";

type Ev = { id: string; title: string; start: string; color: string; before: string; status: string; why: string; after?: string; dropped?: string[] };
type Res = { calendar: string; from: string; days: number; events: Ev[] };

// Staff tool: preview the new calendar description layout on existing party events,
// convert a few at a time, and undo (the original text is backed up first).
export default function LayoutTool() {
  const [cal, setCal] = useState<"live" | "test">("live");
  const [days, setDays] = useState(30);
  const [r, setR] = useState<Res | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [login, setLogin] = useState(false);

  const load = () => {
    setBusy("Loading..."); setErr("");
    fetch(`/api/staff/evdesc?cal=${cal}&days=${days}`).then(async (x) => {
      if (x.status === 401) { setLogin(true); return; }
      const j = await x.json(); setR(j); setSel(new Set());
    }).catch(() => setErr("Could not load.")).finally(() => setBusy(""));
  };
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- reload when the calendar or range changes
  useEffect(load, [cal, days]);

  const post = async (path: string, body: object) => {
    const x = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return x.json();
  };
  const convert = async () => {
    const ids = [...sel].slice(0, 10);
    if (!ids.length) return;
    setBusy(`Converting ${ids.length}...`);
    const j = await post("/api/staff/evdesc", { cal, ids });
    setBusy("");
    setErr(j.skipped?.length ? `Skipped: ${j.skipped.map((s: { why: string }) => s.why).join("; ")}` : "");
    load();
  };
  const undoAll = async () => {
    if (!window.confirm("Put back the original description on every converted event of this calendar?")) return;
    setBusy("Undoing...");
    for (let i = 0; i < 30; i++) { const j = await post("/api/staff/evdesc/undo", { cal }); if (!j.more) break; }
    setBusy(""); load();
  };

  if (login) return <div className="bk"><div className="in"><p>Please <a href="/api/staff/login?next=/staff/calendar-layout">sign in</a> as the store account.</p></div></div>;
  const conv = r?.events.filter((e) => e.status === "convert") ?? [];
  return (
    <div className="bk"><div className="in" style={{ maxWidth: 1100 }}>
      <h2>Calendar descriptions: preview and convert</h2>
      <p className="note">Nothing changes until you tick events and press Convert. The original text is saved first, and Undo puts it back. PENDING, CLOSED and all-day events are never touched.</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <label className="chk"><input type="radio" checked={cal === "live"} onChange={() => setCal("live")} /> Real calendar</label>
        <label className="chk"><input type="radio" checked={cal === "test"} onChange={() => setCal("test")} /> Test calendar</label>
        <label className="chk">Next <input type="number" value={days} onChange={(e) => setDays(Number(e.target.value) || 30)} style={{ width: 70 }} /> days</label>
        <button type="button" onClick={() => setSel(new Set(conv.slice(0, 5).map((e) => e.id)))}>Tick next 5</button>
        <button type="button" disabled={!sel.size || !!busy} onClick={convert}>Convert ticked ({sel.size})</button>
        <button type="button" disabled={!!busy} onClick={undoAll}>Undo all</button>
        <b>{busy}</b>
      </div>
      {err && <p className="err">{err}</p>}
      {r && <p className="note">{r.calendar}: {r.events.length} events, {conv.length} ready to convert, {r.events.filter((e) => e.status === "done").length} already converted.</p>}
      {r?.events.map((e) => (
        <div key={e.id} style={{ borderTop: "1px solid #ccc", padding: "10px 0" }}>
          <label className="chk">
            <input type="checkbox" disabled={e.status !== "convert"} checked={sel.has(e.id)} onChange={(x) => setSel((o) => { const n = new Set(o); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} />
            <b>{e.start.slice(0, 16).replace("T", " ")}</b> {e.title} <span className="note">[{e.status}{e.why ? `: ${e.why}` : ""}]</span>
          </label>
          {e.status === "convert" && (
            <div style={{ display: "flex", gap: 12, fontSize: 13 }}>
              <div style={{ flex: 1, whiteSpace: "pre-wrap", wordBreak: "break-all", background: "#f4f4f4", padding: 8 }}><b>Before</b><br />{e.before.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")}</div>
              <div style={{ flex: 1, background: "#eef7ee", padding: 8 }}><b>After</b><br />
                {/* sandboxed: event text is shown as HTML (like Google Calendar) but can't run scripts */}
                <iframe sandbox="" title="after" srcDoc={`<div style="font:13px Arial,sans-serif;word-break:break-word">${e.after ?? ""}</div>`} style={{ width: "100%", height: 330, border: 0, background: "#fff" }} /></div>
            </div>
          )}
        </div>
      ))}
    </div></div>
  );
}
