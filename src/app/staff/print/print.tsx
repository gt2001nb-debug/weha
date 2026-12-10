"use client";
import { useEffect, useState } from "react";

type P = {
  code: string; child: string; age: string; when: string; status: string; pkg: string; theme: string; kids: string;
  addKids: number; addAdults: number; parent: string; parentPhone: string; parentEmail: string; due: string; closes: string; test: boolean;
};

// Staff print sheet for a party (signed link in the calendar event). When the guest
// list step is built, the submitted guests will be listed here; for now it prints
// the party details and blank rows to fill in by hand.
export default function Print() {
  const [p, setP] = useState<P | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    fetch(`/api/staff/print?b=${encodeURIComponent(q.get("b") ?? "")}&k=${encodeURIComponent(q.get("k") ?? "")}`)
      .then((r) => { if (r.status === 401) { location.href = `/api/staff/login?next=${encodeURIComponent(location.pathname + location.search)}`; return { ok: false, wait: true }; } return r.json(); })
      .then((j) => (j.ok ? setP(j.party) : j.wait ? null : setErr("This link is not valid."))).catch(() => setErr("Could not load. Please try again."));
  }, []);
  if (err) return <div className="bk"><div className="in"><p>{err}</p></div></div>;
  if (!p) return <div className="bk"><div className="in"><p>Loading&hellip;</p></div></div>;
  const rows = Math.max(12, Number(p.kids) || 0);
  const cell = { border: "1px solid #999", padding: "6px 8px", height: 26 } as const;
  return (
    <div className="bk"><div className="in">
      <style>{"@media print{.noprint{display:none}body{background:#fff}}"}</style>
      <button className="big noprint" style={{ background: "#31306D", maxWidth: 240 }} onClick={() => window.print()}>Print</button>
      <h2>{p.test ? "TEST - " : ""}{p.child}&apos;s party{p.age ? ` (turning ${p.age})` : ""}</h2>
      <p style={{ lineHeight: 1.6 }}>
        <b>{p.when}</b><br />
        {p.pkg} package · about {p.kids} kids{p.theme ? ` · Theme: ${p.theme}` : ""}{p.addKids || p.addAdults ? ` · +${p.addKids} kids / +${p.addAdults} adults` : ""}<br />
        Parent: {p.parent} · {p.parentPhone} · {p.parentEmail}<br />
        Status: {p.status} · Guest list due {p.due} (link closes {p.closes}) · Booking ID {p.code}
      </p>
      <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 15 }}>
        <thead><tr><th style={cell}>#</th><th style={cell}>Child&apos;s name</th><th style={cell}>Age</th><th style={cell}>Adult with child</th><th style={cell}>Wristband</th></tr></thead>
        <tbody>{Array.from({ length: rows }, (_, i) => <tr key={i}><td style={{ ...cell, width: 30 }}>{i + 1}</td><td style={cell} /><td style={{ ...cell, width: 50 }} /><td style={cell} /><td style={{ ...cell, width: 80 }} /></tr>)}</tbody>
      </table>
    </div></div>
  );
}
