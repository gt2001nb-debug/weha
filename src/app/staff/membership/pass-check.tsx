"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getConfig, post, when, LABEL, type Pass } from "../../membership/shared";

type Result = Pass & { seenToday: number | null };
type Item = Pass & { id: string; phone: string; email: string; joined: number };
type Charge = { id: string; at: number; status: string; total: string; tries: number; first: boolean };

// The scanner types the code and presses Enter, so the box must always have the cursor.
export default function PassCheck() {
  const [q, setQ] = useState("");
  const [login, setLogin] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [msg, setMsg] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [charges, setCharges] = useState<Record<string, Charge[]>>({});
  const [test, setTest] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const turn = useRef(0); // ignores a slow answer once a newer scan has started

  useEffect(() => {
    getConfig("staff").then((c) => setTest(c.test)).catch(() => {});
    fetch("/api/staff/me").then((r) => r.json()).then((j) => setLogin(!j.user)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!res && !msg) return;
    const t = setTimeout(() => { setRes(null); setMsg(""); }, 10000);
    return () => clearTimeout(t);
  }, [res, msg]);

  const show = useCallback((j: { ok?: boolean; error?: string; result?: Result; passes?: Item[] }) => {
    if (j.error === "login") return setLogin(true);
    if (j.result) return setRes(j.result);
    if (j.passes?.length) return setItems(j.passes);
    setMsg(j.passes ? "No pass found" : j.error === "not_found" ? "Code not recognized" : j.error === "short" ? "Type at least 3 letters or digits" : "Couldn't check. Try again.");
  }, []);

  async function run(call: () => Promise<Parameters<typeof show>[0]>) {
    const n = ++turn.current;
    setRes(null); setMsg(""); setItems(null);
    const j = await call().catch(() => ({ error: "server" }));
    if (n === turn.current) show(j);
    box.current?.focus();
  }
  const check = (body: object) => run(() => post("/api/staff/membership/check", body));
  async function open(id: string) {
    const j = await (await fetch(`/api/staff/membership/list?id=${id}`)).json().catch(() => ({}));
    setCharges((c) => ({ ...c, [id]: j.charges ?? [] }));
  }

  if (login) return (
    <main className="bk mb"><div className="in" style={{ textAlign: "center" }}>
      <h2>Pass Check</h2><p>This page is for staff. Sign in with the store&apos;s Google account.</p>
      <a className="send" style={{ display: "inline-block", textDecoration: "none", maxWidth: 360 }} href="/api/staff/login?next=/staff/membership">Sign in with Google</a>
    </div></main>
  );

  const color = !res ? "" : !res.letIn ? "red" : res.state === "past_due" || res.seenToday ? "yellow" : "green";
  return (
    <main className="bk mb desk"><div className="in">
      <h2>Pass Check</h2>
      {test && <div className="test"><b>TEST MODE.</b> These are Stripe test passes.</div>}
      <form className="scan" onSubmit={(e) => { e.preventDefault(); const v = q; setQ(""); if (v.trim()) check({ q: v }); }}>
        <input ref={box} autoFocus type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Scan the QR code, or type a phone number, name or e-mail"
          placeholder="Scan QR, or type phone, name or e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="plain">Check</button>
      </form>
      <div aria-live="assertive">
        {res && (
          <div className={`ans ${color}`}>
            <b>{!res.letIn ? (res.state === "past_due" ? "PAYMENT PAST DUE" : "NOT ACTIVE") : res.state === "past_due" ? "PAYMENT PAST DUE" : res.seenToday ? "ALREADY SCANNED TODAY" : "ACTIVE"}</b>
            <div className="kids">{res.children}</div>
            {res.letIn && <div>{res.adults} adults free</div>}
            <div>{!res.letIn ? "Do not let in. Call the manager."
              : res.state === "past_due" ? `Let in, and ask them to update their card. OK until ${when(res.until)}.`
              : res.seenToday ? `First scan at ${when(res.seenToday)}. Check it is the same family.`
              : res.state === "ending" ? `Cancelled, still good until ${when(res.until)}` : `Paid through ${when(res.until)}`}</div>
          </div>
        )}
        {msg && <div className="ans red"><b>{msg.toUpperCase()}</b></div>}
      </div>
      <p><button className="plain" onClick={() => run(async () => (await fetch("/api/staff/membership/list")).json())}>Show all passes</button></p>
      {items?.map((p) => (
        <div className="row2" key={p.id}>
          <div className="top">
            <div><b>{p.children}</b> ({p.parent})<br /><span className="note">{p.phone} · {p.email} · joined {when(p.joined)}</span></div>
            <span className={`state ${p.state}`}>{LABEL[p.state]}</span>
          </div>
          <div className="top" style={{ marginTop: 8 }}>
            <span>{p.total} every {p.interval}{p.state === "active" ? `, next charge ${when(p.until)}` : p.until ? `, until ${when(p.until)}` : ""}</span>
            <span><button className="plain" onClick={() => open(p.id)}>Charges</button> <button className="plain" onClick={() => check({ id: p.id })}>Check in</button></span>
          </div>
          {charges[p.id] && (charges[p.id].length ? (
            <table><thead><tr><th>Date</th><th>Amount</th><th>Result</th></tr></thead><tbody>
              {charges[p.id].map((c) => <tr key={c.id}><td>{when(c.at)}{c.first && " (sign-up)"}</td><td>{c.total}</td>
                <td>{c.status === "paid" ? "Paid" : c.status === "draft" ? "Charging within the hour" : c.status === "open" ? `Not paid (${c.tries} ${c.tries === 1 ? "try" : "tries"})` : c.status}</td></tr>)}
            </tbody></table>
          ) : <p className="note">No charges yet.</p>)}
        </div>
      ))}
    </div></main>
  );
}
