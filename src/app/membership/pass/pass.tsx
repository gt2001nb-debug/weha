"use client";
import { useEffect, useState } from "react";
import { getConfig, post, when, LABEL, type Config, type Pass } from "../shared";

// Where Stripe sends the customer after paying (?session_id=), and the page behind the e-mailed link (?t=&m=).
export default function PassPage() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [pass, setPass] = useState<Pass | null>(null);
  const [keys, setKeys] = useState({ t: "", m: "" });
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    async function load() {
      getConfig("customer").then((c) => !stop && setCfg(c)).catch(() => {});
      let q = new URLSearchParams(location.search);
      const sid = q.get("session_id");
      if (sid) {
        let r = await post("/api/membership/finish", { session_id: sid });
        for (let i = 0; i < 4 && !r.url && r.error !== "bad session"; i++) {
          await new Promise((ok) => setTimeout(ok, 2500));
          r = await post("/api/membership/finish", { session_id: sid });
        }
        if (!r.url) throw new Error("unpaid");
        history.replaceState(null, "", r.url); // so a refresh or bookmark opens the pass itself
        q = new URL(r.url).searchParams;
      }
      const t = q.get("t") ?? "", m = q.get("m") ?? "";
      const r = await (await fetch(`/api/membership/pass?t=${encodeURIComponent(t)}&m=${encodeURIComponent(m)}`)).json();
      if (!r.ok) throw new Error(r.error);
      if (!stop) { setKeys({ t, m }); setPass(r.pass); }
    }
    load().catch((e) => !stop && setErr(e.message === "unpaid"
      ? "We did not receive your payment yet. If your card was charged, refresh this page in a minute."
      : e.message === "not_found" ? "We couldn't find this pass. Please use the link in your pass e-mail." : "Your pass couldn't load. Please refresh the page."));
    return () => { stop = true; };
  }, []);

  async function manage() {
    setErr("");
    const r = await post("/api/membership/portal", keys).catch(() => ({}));
    if (r.url) location.href = r.url;
    else setErr(`Your billing page couldn't open. Please try again.${r.detail ? ` (Test detail: ${r.detail})` : ""}`);
  }

  const tz = cfg?.timeZone;
  return (<>
    <header className="hdr"><h1>{pass?.name ?? "My pass"}</h1>{cfg && <p>{cfg.contact.displayName}</p>}</header>
    <main className="bk mb"><div className="in">
      {pass?.test && <div className="test"><b>TEST MODE.</b> No real money was taken.</div>}
      {!pass && !err && <p className="msg" role="status">Getting your pass…</p>}
      {pass && (<>
        <div className="pass">
          <span className={`state ${pass.state}`}>{LABEL[pass.state]}</span>
          {pass.state !== "inactive" && <img className="qr" src={`/api/membership/qr?t=${encodeURIComponent(keys.t)}`} alt="Pass QR code" width={300} height={300} />}
          <p style={{ fontSize: 20, fontWeight: 700, margin: "6px 0" }}>{pass.children}</p>
          {pass.state !== "inactive" && <p>Show this code at the front desk. {pass.adults} adults get in free.</p>}
          <p>{{
            active: `${pass.total} every ${pass.interval}. Next charge ${when(pass.until, tz)}.`,
            ending: `Cancelled. Works until ${when(pass.until, tz)}; no more charges.`,
            past_due: "Your last payment didn't go through. Please update your card.",
            inactive: `This pass has ended${pass.until ? ` (${when(pass.until, tz)})` : ""}.`,
          }[pass.state]}</p>
        </div>
        {pass.state !== "inactive" && <p className="note">Take a screenshot of the code so you have it at the door. The link is also in your pass e-mail.</p>}
        {pass.canManage && <button className="send" onClick={manage}>Manage or cancel</button>}
        {pass.state === "inactive" && <p style={{ textAlign: "center" }}><a href="/membership">Join again</a></p>}
      </>)}
      {err && <p className="err" role="alert">{err}</p>}
      {cfg && <p className="note" style={{ textAlign: "center" }}>Questions? Call {cfg.contact.phone}.</p>}
    </div></main>
  </>);
}
