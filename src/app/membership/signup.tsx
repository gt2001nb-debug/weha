"use client";
import { useEffect, useState } from "react";
import { money } from "@/lib/booking/quote";
import { passPrice } from "@/lib/membership/status";
import { getConfig, post, type Config } from "./shared";

const FIELD: Record<string, string> = {
  parent_name: "Please enter your name.", email: "Please check your e-mail address.", phone: "Please enter a 10-digit phone number.",
  children: "Please enter each child's name.", agree: "Please tick the box to agree to the recurring charge.",
};

export default function Signup() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [f, setF] = useState({ parent_name: "", email: "", phone: "", agree: false, website: "" });
  const [kids, setKids] = useState([""]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { getConfig().then(setCfg).catch(() => setErr("The page couldn't load. Please refresh.")); }, []);
  if (!cfg) return <main className="msg" role="status">{err || "Loading…"}</main>;

  const m = cfg.membership, every = m.interval, one = passPrice(m, 1), p = passPrice(m, kids.length);
  const set = (k: keyof typeof f, v: string | boolean) => setF({ ...f, [k]: v });

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    const r = await post("/api/membership/start", { ...f, children: kids }).catch(() => ({ error: "server" }));
    if (r.url) { location.href = r.url; return; }
    setBusy(false);
    const bad = [...new Set(((r.fields ?? []) as string[]).map((x) => FIELD[x.split(".")[0]]).filter(Boolean))];
    setErr(bad.length ? bad.join("\n") : r.error === "closed" ? "Sign-up is not open yet." : `Something went wrong. Please try again or call ${cfg!.contact.phone}.${r.detail ? `\n(Test detail: ${r.detail})` : ""}`);
  }

  return (<>
    <header className="hdr"><h1>{m.name}</h1><p>{cfg.contact.displayName}</p></header>
    <main className="bk mb"><div className="in">
      {cfg.test && <div className="test"><b>TEST MODE.</b> No real money. Use a Stripe test card, never a real one.{every === "day" && " For testing, the pass is charged every day instead of every month."}</div>}
      <div className="price"><b>{money(m.priceCents)}</b><span>plus tax, per child, every {every} ({money(one.total)} with tax)</span></div>
      <ul className="gets">
        <li>Unlimited open play for your child</li>
        <li>{m.adultsPerChild} adults get in free with each child</li>
        <li>Cancel online any time; your pass works until the end of the {every} you paid for</li>
      </ul>
      {!cfg.open ? <p className="warn">Sign-up is not open yet. Please call {cfg.contact.phone}.</p> : (
        <form onSubmit={join} noValidate>
          <h2>Children</h2>
          {kids.map((k, i) => (
            <div className="kid" key={i}>
              <input type="text" aria-label={`Child ${i + 1} name`} placeholder={`Child ${i + 1} name`} maxLength={40} value={k} onChange={(e) => setKids(kids.map((x, j) => (j === i ? e.target.value : x)))} />
              {kids.length > 1 && <button type="button" className="plain" aria-label={`Remove child ${i + 1}`} onClick={() => setKids(kids.filter((_, j) => j !== i))}>Remove</button>}
            </div>
          ))}
          {kids.length < m.maxChildren && <button type="button" className="plain" onClick={() => setKids([...kids, ""])}>Add another child</button>}
          <h2>Parent or guardian</h2>
          <label htmlFor="n">Name</label>
          <input id="n" type="text" autoComplete="name" value={f.parent_name} onChange={(e) => set("parent_name", e.target.value)} />
          <label htmlFor="e">E-mail</label>
          <input id="e" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
          <label htmlFor="p">Phone</label>
          <input id="p" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
          <input className="hp" tabIndex={-1} aria-hidden="true" autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
          <div className="sum">
            <div><span>{kids.length} {kids.length === 1 ? "child" : "children"} × {money(m.priceCents)}</span><span>{money(p.sub)}</span></div>
            <div><span>CT sales tax ({m.taxPercent}%)</span><span>{money(p.tax)}</span></div>
            <div className="t"><span>Charged today, then every {every}</span><span>{money(p.total)}</span></div>
          </div>
          <label className="agree"><input type="checkbox" checked={f.agree} onChange={(e) => set("agree", e.target.checked)} />
            <span>I agree that my card is charged {money(p.total)} today and automatically every {every} until I cancel. I can cancel online any time from the link in my pass e-mail. There is no refund for the time already paid for.</span></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="send" disabled={busy}>{busy ? "Opening checkout…" : "Join and pay by card"}</button>
        </form>
      )}
      <p className="note" style={{ textAlign: "center" }}>Questions? Call {cfg.contact.phone}.</p>
    </div></main>
  </>);
}
