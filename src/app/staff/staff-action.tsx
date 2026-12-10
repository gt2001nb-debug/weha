"use client";
import { useEffect, useState } from "react";

type Info = { pending: boolean; over: boolean; title: string; clean: string; email: string; parent: string; kids: string; pkg: string; when: string; date: string };
type View = { ok: boolean; msg?: string; info?: Info; draft?: { subject: string; text: string } | null };
type Day = { date: string; label: string; allDay: string[]; slots: { label: string; used: number; rooms: number; events: Ev[] }[]; other: Ev[] };
type Ev = { title: string; time: string; hi: boolean; kind: string };
const BG: Record<string, string> = { over: "#f8c9c9", closed: "#d9d9d9", pending: "#e4e4e4", green: "#c9ebc9", other: "#d6e6fa" };

function DayCal({ b, k, start, refresh }: { b: string; k: string; start: string; refresh: number }) {
  const [ds, setDs] = useState(start);
  const [d, setD] = useState<Day | null>(null);
  useEffect(() => { fetch(`/api/staff/day?ds=${ds}&b=${b}&k=${k}`).then((r) => r.json()).then(setD).catch(() => {}); }, [ds, b, k, refresh]);
  const move = (n: number) => { const [y, m, dd] = ds.split("-").map(Number); setDs(new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10)); };
  const card = (e: Ev, i: number) => <div key={i} className={`ev${e.hi ? " hi" : ""}`} style={{ background: BG[e.kind] }}><b>{e.title}</b><br /><span>{e.time}{e.hi ? " - THIS BOOKING" : ""}</span></div>;
  return (
    <div className="calbox" style={{ opacity: d && d.date === ds ? 1 : 0.5 }}>
      <div className="calnav"><button type="button" onClick={() => move(-1)}>&lsaquo; Prev day</button><b>{d?.label ?? ds}</b><button type="button" onClick={() => move(1)}>Next day &rsaquo;</button></div>
      {d?.allDay.map((t, i) => <div key={i} className="ev" style={{ background: "#d9d9d9", marginBottom: 6 }}><b>{t}</b> (all day)</div>)}
      {d?.slots.map((s) => (
        <div className="slotrow" key={s.label}>
          <div className="slothd"><b>{s.label}</b> <span className={s.used >= s.rooms ? "full" : "room"}>{s.used} of {s.rooms} rooms used{s.used >= s.rooms ? " - FULL" : ""}</span></div>
          <div className="evrow">{s.events.length ? s.events.map(card) : <span className="none">open</span>}</div>
        </div>
      ))}
      {!!d?.other.length && <div className="slotrow"><div className="slothd"><b>Other events</b></div><div className="evrow">{d.other.map(card)}</div></div>}
      <div className="legend"><span style={{ background: BG.pending }}>grey = PENDING</span><span style={{ background: BG.green }}>green = confirmed online booking</span><span style={{ background: BG.other }}>blue = other</span><span style={{ background: BG.over }}>red = OVERBOOKED</span></div>
    </div>
  );
}

function Countdown() {
  const [n, setN] = useState(10);
  useEffect(() => {
    if (n <= 0) { try { window.close(); } catch { /* not allowed */ } return; }
    const t = setTimeout(() => setN(n - 1), 1000);
    return () => clearTimeout(t);
  }, [n]);
  return <p style={{ fontWeight: "bold", marginTop: 14 }}>{n > 0 ? `This window will close in ${n} seconds...` : "You can close this tab now."}</p>;
}

export default function StaffAction({ kind }: { kind: "confirm" | "decline" }) {
  const [q, setQ] = useState({ b: "", k: "" });
  const [v, setV] = useState<View | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [alt, setAlt] = useState("");
  const [who, setWho] = useState("");
  const [res, setRes] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(location.search), b = p.get("b") ?? "", k = p.get("k") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address bar
    setQ({ b, k });
    fetch(`/api/staff/view?kind=${kind}&b=${encodeURIComponent(b)}&k=${encodeURIComponent(k)}`).then((r) => r.json()).then((j: View) => {
      setV(j);
      if (j.draft) { setSubject(j.draft.subject); setBody(j.draft.text); }
    }).catch(() => setV({ ok: false, msg: "Could not load. Please try again." }));
  }, [kind]);

  const post = async (path: string, extra: Record<string, string>) => {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ b: q.b, k: q.k, ...extra }) });
    return r.json();
  };
  const confirm = async () => {
    if (!who.trim()) { setRes({ ok: false, msg: "Please type your name first, so we know who confirmed this party." }); return; }
    setBusy(true); setRes(null);
    const j = await post("/api/staff/confirm", { subject, body, who }).catch(() => ({ ok: false, msg: "Network problem. Please try again." }));
    setRes(j); setBusy(!!j.ok);
  };
  const preview = async () => {
    setBusy(true); setRes(null);
    const j = await post("/api/staff/decline-preview", { alt }).catch(() => ({ ok: false, msg: "Network problem. Please try again." }));
    setBusy(false);
    if (!j.ok) { setRes(j); return; }
    setSubject(j.subj); setBody(j.body); setReviewing(true);
  };
  const decline = async () => {
    if (!who.trim()) { setRes({ ok: false, msg: "Please type your name first, so we know who sent this." }); return; }
    setBusy(true); setRes(null);
    const j = await post("/api/staff/decline", { alt, subject, body, who }).catch(() => ({ ok: false, msg: "Network problem. Please try again." }));
    setRes(j); setBusy(!!j.ok);
  };

  const i = v?.info;
  let main: React.ReactNode = <p>Loading&hellip;</p>;
  if (v && !v.ok) main = <><h2>{kind === "confirm" ? "Link problem" : "Nothing to decline"}</h2><p>{v.msg}</p></>;
  else if (i && kind === "confirm" && !i.pending) main = <><h2>Already confirmed</h2><div className="box"><b>{i.title}</b><br />{i.when}</div><p>Nothing was sent again.</p></>;
  else if (i && kind === "confirm" && i.over) main = <><h2 style={{ color: "#b00" }}>Time slot already full</h2><div className="box"><b>{i.title}</b><br />{i.when}</div><p>This slot was already taken when the payment came in. Please call the customer to move the party or refund. Do not confirm.</p></>;
  else if (i && kind === "decline" && !i.pending && !i.over) main = <><h2>Already confirmed</h2><div className="box"><b>{i.title}</b><br />{i.when}</div><p>This party is already confirmed, so this button does nothing. Please handle it by hand.</p></>;
  else if (i && kind === "confirm") main = (<>
    <h2>Review and send the confirmation</h2>
    <div className="box"><b>{i.clean}</b><br />{i.when}<br />{i.pkg} package, {i.kids} kids<br />Customer: {i.parent}</div>
    <p>Have you checked the calendar (no more than 3 parties side by side in this slot)?</p>
    <p>This e-mail will be sent to <b>{i.email}</b>. Read it and change anything you like before sending.</p>
    <label><b>Subject</b></label><input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} />
    <label><b>Message</b></label><textarea value={body} onChange={(e) => setBody(e.target.value)} style={{ minHeight: 340 }} />
    <label><b>Your name (who is confirming)</b></label><input type="text" placeholder="Type your name" maxLength={60} autoComplete="name" value={who} onChange={(e) => setWho(e.target.value)} />
    <button className="big" style={{ background: "#1f8c3d" }} disabled={busy} onClick={confirm}>{busy && !res ? "Sending..." : "Send this e-mail and confirm the party"}</button>
  </>);
  else if (i) main = (<>
    <h2>Date/time not available</h2>
    <div className="box"><b>{i.clean}</b><br />{i.when}<br />Customer: {i.parent} {i.email}</div>
    <p><b>Step 1.</b> Type the alternative date(s) and time(s) to offer, one per line. Example:<br /><i>Saturday, March 6 at 1:00pm<br />Sunday, March 7 at 11:00am</i></p>
    <textarea value={alt} onChange={(e) => { setAlt(e.target.value); setReviewing(false); }} style={{ minHeight: 100 }} placeholder="Alternative dates and times" />
    <button className="big" style={{ background: "#555" }} disabled={busy} onClick={preview}>Preview the e-mail</button>
    {reviewing && (<>
      <p><b>Step 2.</b> This e-mail will be sent to <b>{i.email}</b>. Read it and change anything you like first.</p>
      <label><b>Subject</b></label><input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} />
      <label><b>Message</b></label><textarea value={body} onChange={(e) => setBody(e.target.value)} style={{ minHeight: 340 }} />
      <p style={{ fontSize: 15, color: "#444" }}>Sending also <b>deletes the calendar event</b> (the slot opens again). The deposit stays on the new date unless the customer asks for a refund.</p>
      <label><b>Your name (who is sending this)</b></label><input type="text" placeholder="Type your name" maxLength={60} autoComplete="name" value={who} onChange={(e) => setWho(e.target.value)} />
      <button className="big" style={{ background: "#c62828" }} disabled={busy} onClick={decline}>{busy && !res ? "Sending..." : "Send this e-mail and delete the booking"}</button>
    </>)}
  </>);

  return (
    <div className="bk staff"><div className="in">
      <div className="sw">
        <div className="side">{i && <DayCal b={q.b} k={q.k} start={i.date} refresh={res?.ok ? 1 : 0} />}</div>
        <div className="main">
          {main}
          {res && <p style={{ color: res.ok ? "#1f6b2d" : "#b00", fontWeight: "bold" }}>{res.msg}</p>}
          {res?.ok && <Countdown />}
        </div>
      </div>
    </div></div>
  );
}
