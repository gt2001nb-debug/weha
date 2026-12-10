"use client";
import { useEffect, useState } from "react";

// Staff link from the calendar event and the weha@ e-mail: the booking's files.
export default function Files() {
  const [q, setQ] = useState("");
  const [b, setB] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address bar
  useEffect(() => { const p = new URLSearchParams(location.search); setB(p.get("b") ?? ""); setQ(`b=${encodeURIComponent(p.get("b") ?? "")}&k=${encodeURIComponent(p.get("k") ?? "")}`); }, []);
  if (!q) return null;
  const f = (x: string, label: string) => <li><a href={`/api/staff/file?${q}&f=${x}`} target="_blank" rel="noreferrer">{label}</a></li>;
  return (
    <div className="bk"><div className="in">
      <h2>Booking {b}</h2>
      <ul style={{ fontSize: 18, lineHeight: 2 }}>
        {f("form", "Reservation form (PDF)")}
        {f("quote", "Price quote (PDF)")}
        {f("sig1", "Signature - form")}
        {f("sig2", "Signature - deposit non-refundable")}
      </ul>
    </div></div>
  );
}
