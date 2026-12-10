"use client";
import { useEffect, useState } from "react";

type P = { code: string; child: string; when: string; store: string; phone: string; email: string; letter: string; due: string; closes: string; closesAt: number; test: boolean };

// Parent's guest list page. The guest list form itself is added in a later step;
// the link is made when the booking is made so it never changes.
export default function Guest() {
  const [p, setP] = useState<P | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("t") ?? "";
    fetch(`/api/guest?t=${encodeURIComponent(t)}`).then((r) => r.json()).then((j) => (j.ok ? setP(j.party) : setErr("This guest list link is not valid.")))
      .catch(() => setErr("Could not load. Please try again."));
  }, []);
  return (
    <div className="bk"><div className="in">
      {err && <p>{err}</p>}
      {!p && !err && <p>Loading&hellip;</p>}
      {p && (<>
        {p.test && <div className="test">TEST booking</div>}
        <h2>Guest list for {p.child}&apos;s party</h2>
        <p><b>{p.when}</b></p>
        <p>We will e-mail you this link about 2 weeks before the party ({p.letter}). The guest list form will open here then.</p>
        <p>Please send your guest list by <b>{p.due}</b>. This link closes <b>{p.closes}</b>.</p>
        <p>Questions? Call {p.phone} or e-mail {p.email}.</p>
        <p style={{ color: "#777", fontSize: 14 }}>Booking ID {p.code}</p>
      </>)}
    </div></div>
  );
}
