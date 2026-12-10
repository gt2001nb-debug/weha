"use client";
import { useEffect, useState } from "react";

// Staff link from the calendar event and the store e-mail: the booking's files.
export default function Files() {
  const [q, setQ] = useState("");
  const [b, setB] = useState("");
  const [list, setList] = useState<{ f: string; label: string }[] | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(location.search), qq = `b=${encodeURIComponent(p.get("b") ?? "")}&k=${encodeURIComponent(p.get("k") ?? "")}`;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address bar
    setB(p.get("b") ?? ""); setQ(qq);
    fetch(`/api/staff/file?${qq}&f=list`).then((r) => { if (r.status === 401) { location.href = `/api/staff/login?next=${encodeURIComponent(location.pathname + location.search)}`; return new Promise<never>(() => {}); } return r.json(); }).then((j) => setList(j.ok ? j.files : [])).catch(() => setList([]));
  }, []);
  if (!q) return null;
  return (
    <div className="bk"><div className="in">
      <h2>Booking {b}</h2>
      {!list && <p>Loading&hellip;</p>}
      {list && !list.length && <p>No files found for this link.</p>}
      <ul style={{ fontSize: 18, lineHeight: 2 }}>
        {list?.map((x) => <li key={x.f}><a href={`/api/staff/file?${q}&f=${x.f}`} target="_blank" rel="noreferrer">{x.label}</a></li>)}
      </ul>
    </div></div>
  );
}
