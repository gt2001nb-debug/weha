"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { SignatureBox, type SigHandle } from "./signature-pad";
import { quote, money } from "@/lib/booking/quote";
import type { StoreSettings } from "@/lib/settings";

type Booking = Omit<StoreSettings["booking"], "calendarId" | "formTemplateKey">;
type Config = {
  name: string; contact: StoreSettings["contact"]; branding: StoreSettings["branding"];
  booking: Booking; hasTemplate: boolean; cardTotalCents: number; test: boolean;
};
type Avail = { today: string; minDate: string; maxDate: string; days: { date: string; slots: { id: string; open: boolean }[] }[]; user?: string };
type PayMethod = "cash" | "zelle";
const FS = { border: 0, padding: 0, margin: 0, minWidth: 0 } as const;

const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad2 = (n: number) => String(n).padStart(2, "0");
const usd = (c: number) => money(c).replace(/\.00$/, "");

/** Online card booking (customers) or, with `staff`, the in-store cash/Zelle page on the front-desk iPad. */
export default function BookingForm({ staff = false }: { staff?: boolean }) {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [av, setAv] = useState<Avail | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [mi, setMi] = useState(0);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [popup, setPopup] = useState<"" | "soon" | "far">("");
  const [v, setV] = useState<Record<string, string>>({ cheese_pizza: "", pepperoni_pizza: "" });
  const [pkg, setPkg] = useState("");
  const [themeLater, setThemeLater] = useState(false);
  const [aoSkip, setAoSkip] = useState(false);
  const [initials, setInitials] = useState<string[]>([]);
  const [miss, setMiss] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [payUrl, setPayUrl] = useState("");
  const sig1 = useRef<SigHandle>(null), sig2 = useRef<SigHandle>(null);
  const slotsRef = useRef<HTMLDivElement>(null);
  // In-store (staff) state
  const [needLogin, setNeedLogin] = useState(false);
  const [locked, setLocked] = useState(false);
  const [editing, setEditing] = useState(false);
  const [payM, setPayM] = useState<PayMethod | "">("");
  const [pay, setPay] = useState({ amount: "", date: "", by: "" });
  const [receipt, setReceipt] = useState<File | null>(null);
  const [extras, setExtras] = useState<File[]>([]);
  const [done, setDone] = useState<{ id: string; pdf: string; mailed: boolean } | null>(null);
  const staffRef = useRef<HTMLDivElement>(null);

  const now = new Date();
  const signedDate = `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;

  const loadAv = () =>
    fetch(staff ? "/api/staff/instore/availability" : "/api/book/availability")
      .then((r) => { if (r.status === 401) { setNeedLogin(true); return Promise.reject(); } return r.ok ? r.json() : Promise.reject(); })
      .then((a: Avail) => { setAv(a); if (staff) setPay((p) => ({ ...p, date: p.date || a.today, amount: p.amount || "" })); })
      .catch(() => setLoadErr("Could not load open dates. Please refresh the page."));
  useEffect(() => {
    fetch("/api/book/config").then((r) => r.json()).then((c: Config) => {
      setCfg(c);
      setInitials(c.booking.policies.map(() => ""));
      document.title = staff ? `${c.name} - In-store booking (staff)` : `${c.name} - Book a Birthday Party`;
      if (staff) setPay((p) => ({ ...p, amount: String(c.booking.depositCents / 100) }));
      document.documentElement.style.setProperty("--c-primary", c.branding.colors.primary);
    }).catch(() => setLoadErr("Could not load the form. Please refresh the page."));
    loadAv();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const AV = useMemo(() => Object.fromEntries((av?.days ?? []).map((d) => [d.date, d.slots])), [av]);
  const months = useMemo(() => {
    if (!av) return [] as string[];
    const out: string[] = [];
    const [ty, tm] = av.today.split("-").map(Number);
    const [my, mm] = av.maxDate.split("-").map(Number);
    for (let i = 0; ; i++) {
      const d = new Date(ty, tm - 1 + i, 1);
      const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      out.push(key);
      if (d.getFullYear() * 12 + d.getMonth() > my * 12 + mm || i > 24) break;
    }
    return out;
  }, [av]);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const b = cfg?.booking;
  const pk = b?.packages.find((p) => p.code === pkg);
  const isBasic = !pk || pk.code === b?.packages[0]?.code;
  const q = b && pk ? quote(b, { packageCode: pkg, additionalKids: v.additional_kids, additionalAdults: v.additional_adults, cheesePizza: aoSkip ? 0 : v.cheese_pizza, pepperoniPizza: aoSkip ? 0 : v.pepperoni_pizza }) : null;
  const label = (id: string) => b?.slotLabels[id] ?? id;

  if (staff && needLogin) return (
    <div className="bk"><div className="in" style={{ textAlign: "center" }}>
      <h2>Staff sign-in</h2>
      <p>This page is for staff. Sign in with the store&apos;s Google account.</p>
      <a className="send" style={{ display: "inline-block", textDecoration: "none", maxWidth: 360 }} href="/api/staff/login?next=/staff/book">Sign in with Google</a>
    </div></div>
  );
  if (loadErr && !cfg) return <div className="bk"><div className="in"><p className="err">{loadErr}</p></div></div>;
  if (!cfg || !b) return <div className="bk"><div className="in"><p>Loading…</p></div></div>;
  const logo = <img src={cfg.branding.logoUrl ?? "https://static.wixstatic.com/media/5683bb_58aec1d4799b4699a0c73582623a34e7~mv2.png/v1/fit/w_460,h_130,al_c,q_85/angelland-logo.png"} alt={cfg.name} width={230} height={65} style={{ maxWidth: "70%", height: "auto" }} />;
  const c = cfg.contact, phoneHref = `tel:+1${c.phone.replace(/\D/g, "")}`;
  const sendTxt = `Continue to pay the ${usd(b.depositCents)} deposit by card (${b.cardFeePercent}% booking fee applies)`;

  function customerMissing() {
    const m: string[] = [];
    if (!date || !time) m.push("Party date and time (pick from the calendar)");
    const need: [string, string][] = [["child_name", "Birthday Boy/Girl Name"], ["child_age", "Age, will be turning"], ["approx_children", "Approx. number of children"],
      ["parent_name", "Parent/Guardian Name"], ["best_number", "Primary phone number"], ["email", "Primary e-mail"],
      ["additional_kids", "Additional kids (enter 0 if none)"], ["additional_adults", "Additional adults (enter 0 if none)"], ["parent_name_p2", "Parent/Guardian Name (signature)"]];
    need.forEach(([k, l]) => { if (!(v[k] ?? "").trim()) m.push(l); });
    if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) m.push("a valid e-mail");
    if (!pkg) m.push("Party Package");
    if (pkg && !isBasic && !(v.theme ?? "").trim() && !themeLater) m.push("Theme (or tick Pick theme later)");
    if (!sig2.current?.inked()) m.push("Signature under the non-refundable deposit terms");
    const noinit = initials.map((x, i) => (x.trim() ? 0 : i + 1)).filter(Boolean);
    if (noinit.length) m.push(`Initials for item(s) ${noinit.join(", ")}`);
    if (!sig1.current?.inked()) m.push("Signature");
    return m;
  }

  function customerPayload() {
    return {
      ...v, party_date: date, party_time: time, package: pkg, theme: isBasic || themeLater ? "" : v.theme ?? "",
      theme_later: !isBasic && themeLater, addon_skip: aoSkip,
      cheese_pizza: aoSkip ? "0" : v.cheese_pizza || "0", pepperoni_pizza: aoSkip ? "0" : v.pepperoni_pizza || "0",
      initials: initials.map((x) => x.trim()), signed_date: signedDate,
      signature_png: sig1.current!.png(), signature2_png: sig2.current!.png(), website: v.website ?? "",
    };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cfg || !b) return;
    if (staff) return;
    setErr("");
    const m = customerMissing();
    if (m.length) { setMiss(m); return; }
    const payload = customerPayload();
    setBusy("Sending... please wait");
    let j: { ok: boolean; error?: string; url?: string; bookingId?: string; ref?: string; upload?: string };
    try {
      j = await (await fetch("/api/book/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })).json();
    } catch { j = { ok: false }; }
    if (!j.ok) {
      setBusy("");
      if (j.error === "too_soon") { setPopup("soon"); setErr(`Please e-mail or call us for parties within ${b.minDaysAhead} days.`); }
      else if (j.error === "too_far") { setPopup("far"); setErr(`Please e-mail or call us for parties more than ${b.maxMonthsAhead} months away.`); }
      else if (j.error === "slot_full") { setErr("Sorry, that time was just taken. Please pick another time above."); setTime(""); loadAv(); slotsRef.current?.scrollIntoView({ block: "center" }); }
      else setErr(`Sorry, something went wrong. Please try again, or call ${c.phone}.`);
      return;
    }
    // Make the filled form and the quote here in the browser, then go to Stripe.
    setBusy("Preparing your form...");
    try {
      const { buildFormPdf, buildQuotePdf } = await import("@/lib/booking/pdf");
      const nowEt = new Date().toLocaleString("en-US", { timeZone: "America/New_York", month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", "");
      const pd = { ...payload, bookingId: j.bookingId!, submitted_at: nowEt } as unknown as Parameters<typeof buildFormPdf>[2];
      pd.theme = themeLater && !isBasic ? "Pick later" : pd.theme;
      const up = (kind: string, bytes: Uint8Array) => fetch(`/api/book/upload?ref=${j.ref}&k=${j.upload}&kind=${kind}`, { method: "PUT", headers: { "content-type": "application/pdf" }, body: bytes as BodyInit });
      const qpdf = await buildQuotePdf(b as StoreSettings["booking"], pd, c, label(time));
      await up("quote", qpdf);
      if (cfg.hasTemplate) {
        const tpl = await (await fetch("/api/book/template")).arrayBuffer();
        await up("form", await buildFormPdf(tpl, b as StoreSettings["booking"], pd, c.phone));
      }
    } catch (x) { console.log("pdf", x); }
    setPayUrl(j.url!);
    setBusy("");
    window.location.href = j.url!;
  }

  // ---------- In-store (staff) flow ----------
  function customerFinished() {
    setErr("");
    const m = customerMissing();
    if (m.length) { setMiss(m); return; }
    setLocked(true); setEditing(false);
    setTimeout(() => staffRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function book() {
    if (!cfg || !b) return;
    setErr("");
    const m = customerMissing();
    if (!payM) m.push("Pay Cash or Pay Zelle");
    if (!(Number(pay.amount) > 0)) m.push("Amount received");
    if (!pay.date) m.push("Date received");
    if (!pay.by.trim()) m.push("Received by (your name)");
    if (!receipt) m.push(payM === "zelle" ? "Screenshot of the Zelle payment" : "Photo of the receipt");
    if (m.length) { setMiss(m); return; }
    const form = customerPayload();
    const pm = payM as PayMethod;
    const call = async (url: string, init: RequestInit) => {
      const r = await fetch(url, init);
      const j = await r.json().catch(() => ({ ok: false, error: "server" }));
      if (r.status === 401) { setNeedLogin(true); throw new Error("login"); }
      return j as { ok: boolean; error?: string; [k: string]: unknown };
    };
    try {
      setBusy("Booking... please wait");
      const st = await call("/api/staff/instore/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ form, pay: { method: pm, amount: pay.amount, date: pay.date, by: pay.by } }) });
      if (!st.ok) {
        setBusy("");
        if (st.error === "slot_full") { setErr("Sorry, that time slot is now full. Tap \"Edit customer info\" and pick another time."); loadAv(); }
        else setErr(`Could not book (${st.error}). Please try again.`);
        return;
      }
      const ref = String(st.ref), key = String(st.upload), id = String(st.bookingId);
      const up = async (kind: string, body: Blob | Uint8Array, type: string) => {
        const j = await call(`/api/staff/instore/upload?ref=${ref}&k=${key}&kind=${kind}`, { method: "PUT", headers: { "content-type": type }, body: body as BodyInit });
        if (!j.ok) throw new Error(`${kind}: ${j.error}`);
      };
      setBusy("Making the reservation form...");
      const { buildFormPdf, buildQuotePdf } = await import("@/lib/booking/pdf");
      const nowEt = new Date().toLocaleString("en-US", { timeZone: "America/New_York", month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", "");
      const pd = { ...form, bookingId: id, submitted_at: nowEt, pay: { method: pm, amountCents: Math.round(Number(pay.amount) * 100), date: `${pay.date.slice(5, 7)}/${pay.date.slice(8)}/${pay.date.slice(0, 4)}`, by: pay.by.trim() } } as unknown as Parameters<typeof buildFormPdf>[2];
      pd.theme = themeLater && !isBasic ? "Pick later" : pd.theme;
      let formPdf: Uint8Array | null = null;
      if (cfg.hasTemplate) {
        const tpl = await (await fetch("/api/book/template")).arrayBuffer();
        formPdf = await buildFormPdf(tpl, b as StoreSettings["booking"], pd, c.phone);
      }
      const qpdf = await buildQuotePdf(b as StoreSettings["booking"], pd, c, label(time));
      setBusy("Saving files...");
      if (formPdf) await up("form", formPdf, "application/pdf");
      await up("quote", qpdf, "application/pdf");
      await up("receipt", receipt!, receipt!.type || "image/jpeg");
      for (const f of extras) await up("extra", f, f.type || "application/octet-stream");
      setBusy("Putting it on the calendar and e-mailing the parent...");
      const fin = await call("/api/staff/instore/finish", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ref, k: key }) });
      setBusy("");
      if (!fin.ok) {
        if (fin.error === "slot_full") { setErr("Sorry, that time slot just filled up. Tap \"Edit customer info\", pick another time and tap Book again."); loadAv(); }
        else setErr(`Could not finish the booking (${fin.error}). Tap Book again.`);
        return;
      }
      const url = formPdf ? URL.createObjectURL(new Blob([formPdf as BlobPart], { type: "application/pdf" })) : "";
      setDone({ id, pdf: url, mailed: fin.mailed !== false });
      if (url) printPdf(url);
    } catch (x) {
      setBusy("");
      if ((x as Error).message !== "login") setErr(`Something went wrong: ${(x as Error).message}. Please try again.`);
    }
  }

  function printPdf(url: string) {
    // Print the form only (not the quote). Hidden frame first; the button below opens it if the iPad blocks that.
    try {
      const f = document.createElement("iframe");
      f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
      f.src = url;
      f.onload = () => { try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { /* blocked */ } };
      document.body.appendChild(f);
    } catch { /* ignore */ }
  }

  const pickExtras = (fl: FileList | null) => {
    const add = Array.from(fl ?? []);
    const bad = add.find((f) => f.type === "application/pdf" && f.size > 8_000_000);
    if (bad) { setErr(`${bad.name} is too big (PDF max 8 MB).`); return; }
    setExtras((o) => [...o, ...add].slice(0, 5));
  };

  function staffPart() {
    if (!b) return null;
    if (done) return (
      <div className="thanks">
        <h2>Booked! {done.id}</h2>
        <p>The party is on the calendar as <b>confirmed</b> ({payM === "zelle" ? "purple, Zelle" : "green, cash"}).{done.mailed ? " The parent was e-mailed the form and the quote." : " The e-mail to the parent did not go out; please check the store inbox."}</p>
        {done.pdf && <p><a className="send" style={{ display: "inline-block", textDecoration: "none", maxWidth: 320 }} href={done.pdf} target="_blank" rel="noreferrer">Print the reservation form</a></p>}
        <p><button type="button" className="send" style={{ background: "#555", maxWidth: 320 }} onClick={() => window.location.reload()}>Start a new booking</button></p>
      </div>
    );
    if (!locked) return (<>
      {err && <div className="err">{err}</div>}
      <button type="button" className="send" onClick={customerFinished}>Customer: tap here when finished</button>
    </>);
    const lab = payM === "zelle" ? "Zelle" : "Cash";
    return (
      <div ref={staffRef} className="staffbox" style={{ border: "2px solid #31306D", borderRadius: 12, padding: 14, marginTop: 18, background: "#f6f6fb" }}>
        <h2 style={{ marginTop: 0 }}>Staff only</h2>
        <p className="note">Please hand the iPad back to staff. Customer answers are locked.</p>
        <button type="button" className="send" style={{ background: editing ? "#1f8c3d" : "#777", margin: "6px 0" }} onClick={() => setEditing((x) => !x)}>
          {editing ? "Done editing (lock customer info)" : "Edit customer info"}
        </button>
        {editing && <p className="note">Customer info is unlocked above (date/time, details, package, add-ons). Initials and signatures can&apos;t be changed.</p>}
        <div style={{ display: "flex", gap: 10, margin: "10px 0" }}>
          {(["cash", "zelle"] as const).map((m) => (
            <button type="button" key={m} className="send" style={{ margin: 0, background: payM === m ? (m === "zelle" ? "#6a2fa0" : "#1f8c3d") : "#bbb" }} onClick={() => { setPayM(m); setReceipt(null); }}>
              Pay {m === "zelle" ? "Zelle" : "Cash"}
            </button>
          ))}
        </div>
        {payM && (<>
          {payM === "zelle" && <p className="note">Look at the parent&apos;s phone and check the money went to the store&apos;s Zelle before booking.</p>}
          <div className="row">
            <div><label>Amount received ($) *</label><input type="number" inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
            <div><label>Date received *</label><input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></div>
          </div>
          <label>Received by (your name) *</label>
          <input type="text" maxLength={60} value={pay.by} onChange={(e) => setPay({ ...pay, by: e.target.value })} placeholder="Your name" />
          <label>{payM === "zelle" ? "Screenshot of the Zelle payment *" : "Photo of the receipt *"}</label>
          <input key={payM} type="file" accept="image/*" {...(payM === "cash" ? { capture: "environment" as const } : {})} onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
          {receipt && <p className="note">{lab} proof: {receipt.name}</p>}
          <label>Additional documents (optional, up to 5 photos or PDFs, PDF max 8 MB)</label>
          <input type="file" accept="image/*,application/pdf" multiple disabled={extras.length >= 5} onChange={(e) => { pickExtras(e.target.files); e.target.value = ""; }} />
          {extras.length > 0 && <p className="note">{extras.map((f, i) => <span key={i}>{f.name} <button type="button" onClick={() => setExtras((o) => o.filter((_, j) => j !== i))}>remove</button><br /></span>)}</p>}
        </>)}
        {err && <div className="err">{err}</div>}
        <button type="button" className="send" disabled={!!busy || !payM} onClick={book}>{busy || (payM ? `Book (${lab} deposit)` : "Book")}</button>
      </div>
    );
  }

  const ym = months[mi] ?? "";
  const [y, mo] = ym ? ym.split("-").map(Number) : [0, 1];
  const first = ym ? new Date(y, mo - 1, 1).getDay() : 0, nDays = ym ? new Date(y, mo, 0).getDate() : 0;

  return (
    <div className="bk">
      <div className="in">
        <div style={{ textAlign: "center", margin: "4px 0 10px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cfg.contact.homeUrl ? <a href={cfg.contact.homeUrl} title={`${cfg.name} home page`}>{logo}</a> : logo}
        </div>
        <h1>{cfg.name.replace(/^Angel Land\s+/, "")} - Birthday Party <span>Reservation</span> Form</h1>
        {cfg.test && <div className="test"><b>TEST MODE.</b> {staff ? "Bookings" : "Payments use Stripe test cards (no real money). Everything"} go{staff ? "" : "es"} to the test Google account (its calendar and e-mail), not the real party calendar or customers.</div>}
        {staff ? (
          <div className="paid"><b>In-store booking (deposit paid at the desk in cash or by Zelle).</b> The parent fills in the form, initials and signs, then taps &quot;Customer: tap here when finished&quot; and hands the iPad back. Staff then record the payment and tap Book.{av?.user ? <span style={{ display: "block", fontSize: 13, color: "#555", marginTop: 4 }}>Signed in as {av.user}</span> : null}</div>
        ) : (<>
        <div className="paid">Pay your <b>{usd(b.depositCents)} deposit by credit or debit card</b>. A {b.cardFeePercent}% booking fee applies (<b>{usd(cfg.cardTotalCents)} total</b>). To avoid the fee, you can also book in person at {cfg.name} and pay the {usd(b.depositCents)} deposit in cash or by Zelle. After you fill in the form you will go to Stripe&apos;s secure payment page.</div>
        <div className="warn">Paying the deposit does <b>not</b> confirm your booking yet. Your booking stays <b>pending</b> until you receive our confirmation e-mail (within {b.confirmWithinHours} hours). Please do not send out invitations until then.</div>
        </>)}

        <form onSubmit={submit} noValidate>
          <fieldset disabled={(locked && !editing) || !!done} style={FS}>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ display: "none" }} onChange={set("website")} />
          <h2>Party Information</h2>
          {staff ? <p className="note">Pick an open date (pink), then a time. Full time slots say &quot;Unavailable&quot;; closed days don&apos;t show.</p>
            : <p className="note">Pick an open date (pink), then a time. Online booking is for parties more than {b.minDaysAhead} days away &mdash; for sooner dates please e-mail <b>{c.email}</b> or call <b>{c.phone}</b>.</p>}
          <div className="cal">
            <div className="calhd">
              <button type="button" aria-label="Previous month" disabled={mi === 0} onClick={() => setMi(mi - 1)}>&#8249;</button>
              <b>{av ? `${MN[mo - 1]} ${y}` : loadErr || "Loading open dates..."}</b>
              <button type="button" aria-label="Next month" disabled={mi >= months.length - 1} onClick={() => setMi(mi + 1)}>&#8250;</button>
            </div>
            <div className="days dow">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d}>{d}</span>)}</div>
            <div className="days" style={{ minHeight: 266 }}>
              {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
              {Array.from({ length: nDays }, (_, i) => {
                const key = `${ym}-${pad2(i + 1)}`;
                const open = AV[key]?.some((s) => s.open);
                const soon = av && key >= av.today && key < av.minDate;
                const far = av && key > av.maxDate;
                const cls = open ? `d open${date === key ? " sel" : ""}` : soon || far ? "d soon" : "d";
                return (
                  <button type="button" key={key} className={cls} disabled={!open && !soon && !far}
                    onClick={() => { if (open) { setDate(key); setTime(""); } else setPopup(far ? "far" : "soon"); }}>{i + 1}</button>
                );
              })}
            </div>
            {popup && (
              <div className="soonbox" role="dialog" aria-modal="true">
                <div className="box">
                  <h3>{popup === "far" ? `Party more than ${b.maxMonthsAhead} months away?` : `Party in the next ${b.minDaysAhead} days?`}</h3>
                  <p>{popup === "far" ? `Parties more than ${b.maxMonthsAhead} months ahead cannot be booked online yet. Please contact us and we will help you reserve your date:` : `Parties within ${b.minDaysAhead} days can't be booked online. Please contact us and we'll check availability for you:`}</p>
                  <p>E-mail <a href={`mailto:${c.email}`}>{c.email}</a><br />or call <a href={phoneHref}>{c.phone}</a></p>
                  <button type="button" onClick={() => setPopup("")}>OK</button>
                </div>
              </div>
            )}
          </div>
          <div ref={slotsRef} style={{ minHeight: 60 }}>
            {!date && <p className="note">Pick a pink date above to see start times.</p>}
            {date && (AV[date] ?? []).map((s) => (
              <button type="button" key={s.id} disabled={!s.open} className={`slot${time === s.id ? " sel" : ""}`} onClick={() => setTime(s.id)}>
                <span>{label(s.id)}</span><small>{s.open ? "" : "Unavailable"}</small>
              </button>
            ))}
          </div>
          {date && time && <div className="picked">{date.slice(5, 7)}/{date.slice(8)}/{date.slice(0, 4)}, {label(time)}</div>}

          <div className="row">
            <div><label>Birthday Boy/Girl Name *</label><input type="text" onChange={set("child_name")} /></div>
            <div style={{ flex: 0.5 }}><label>Age, will be turning *</label><input type="number" inputMode="numeric" onChange={set("child_age")} /></div>
          </div>
          <label>Approx. Number of children attending *</label><input type="number" inputMode="numeric" onChange={set("approx_children")} />

          <h2>Contact Info</h2>
          <label>Parent/Guardian Name *</label>
          <input type="text" autoComplete="name" onChange={set("parent_name")} onBlur={(e) => { if (!v.parent_name_p2) setV((o) => ({ ...o, parent_name_p2: e.target.value })); }} />
          <div className="row">
            <div><label>Primary phone number *</label><input type="tel" autoComplete="tel" onChange={set("best_number")} /></div>
            <div><label>Secondary number</label><input type="tel" onChange={set("secondary_number")} /></div>
          </div>
          <div className="row">
            <div><label>Primary e-mail *</label><input type="email" autoComplete="email" onChange={set("email")} /></div>
            <div><label>Secondary e-mail</label><input type="email" onChange={set("secondary_email")} /></div>
          </div>

          <h2>Party Package</h2>
          <div className="opts">
            {b.packages.map((p, i) => (
              <div key={p.code}>
                <label><input type="radio" name="package" value={p.code} checked={pkg === p.code} onChange={() => { setPkg(p.code); if (i === 0) setThemeLater(false); }} />
                  {p.name} {usd(p.priceCents)}{i === 0 ? " (Happy birthday Theme ONLY)" : ", (Pick your theme below)"}</label>
                <div className="pk">Incl. {p.includedKids}kids (Birthday child and {p.includedKids - 1} of their friends) and {p.includedAdults} adults, Additional at {usd(p.extraChildCents)}/kid, {money(b.extraAdultCents)}/Adult</div>
              </div>
            ))}
          </div>
          <div className="row">
            <div><label>Additional kids *</label><input type="number" inputMode="numeric" onChange={set("additional_kids")} /></div>
            <div><label>Additional adults *</label><input type="number" inputMode="numeric" onChange={set("additional_adults")} /></div>
          </div>
          <label>Theme (Premium package only) *</label>
          <input type="text" disabled={isBasic || themeLater} value={isBasic || themeLater ? "" : v.theme ?? ""} onChange={set("theme")}
            placeholder={isBasic ? "Premium package only" : themeLater ? "Theme will be picked later" : "Enter the theme"} />
          <label className="chk" style={{ color: isBasic ? "#888" : undefined }}>
            <input type="checkbox" disabled={isBasic} checked={themeLater} onChange={(e) => setThemeLater(e.target.checked)} /> Pick theme later
          </label>
          {!staff && <p className="note">Themes need 3 weeks&apos; notice. If your party is sooner than that, please e-mail <b>{c.email}</b> or call <b>{c.phone}</b> to check your theme before you book.</p>}

          <h2>Add-ons</h2>
          <p className="note">Both packages include <b>{b.includedPizzas} cheese pizzas</b>. Add extra items now, or tick <b>Add later</b> to skip.</p>
          <label className="chk"><input type="checkbox" checked={aoSkip} onChange={(e) => setAoSkip(e.target.checked)} /> Add later / skip add-ons</label>
          <div className="item"><div style={{ flex: 1 }}>Additional adults <span className="note">(from above)</span></div><div><b>{Number(v.additional_adults) || 0}</b> &times; {money(b.extraAdultCents)}</div></div>
          <div className="item"><div style={{ flex: 1 }}>Additional kids <span className="note">{pk ? `(${pk.name}, from above)` : "(pick a package above)"}</span></div><div><b>{Number(v.additional_kids) || 0}</b> &times; {usd(pk?.extraChildCents ?? b.packages[0].extraChildCents)}</div></div>
          {(["cheese_pizza", "pepperoni_pizza"] as const).map((k) => (
            <div className="item" style={{ alignItems: "center" }} key={k}>
              <div style={{ flex: 1 }}>Extra {k === "cheese_pizza" ? "cheese" : "pepperoni"} pizza</div>
              <input type="number" inputMode="numeric" min={0} placeholder="0" disabled={aoSkip} value={aoSkip ? "" : v[k]} onChange={set(k)} style={{ width: 80 }} /> &times; {usd(b.extraPizzaCents)}
            </div>
          ))}
          <div className="terms total">
            {q ? (<>Package ({q.pkg.name}): {money(q.lines[0].cents)}<br />Add-ons: {money(q.sub - q.lines[0].cents)}<br />Sub total: {money(q.sub)}<br />CT tax ({b.taxPercent}%): {money(q.tax)}<br />Total: {money(q.total)}<br />Deposit: -{money(q.dep)}<br /><b style={{ fontSize: 16 }}>Balance due on the day of the party: {money(q.balance)}</b></>)
              : (<>Package: <i>pick one above</i><br />Balance due on the day of the party: &mdash;</>)}
          </div>

          </fieldset>
          <fieldset disabled={locked || !!done} style={FS}>
          <h2>Deposit info</h2>
          {staff ? <p>Deposit paid in person, in cash or by Zelle: <b>{usd(b.depositCents)}</b></p> : (
          <p>Deposit paid by credit/debit card: <b>{usd(b.depositCents)} + {b.cardFeePercent}% booking fee = {usd(cfg.cardTotalCents)}</b><br />
            <span style={{ fontSize: 13, color: "#555" }}>To avoid the booking fee, you can also book in person at {cfg.name} and pay the {usd(b.depositCents)} deposit in cash or by Zelle.</span></p>)}
          <div className="terms">{b.nonRefundableText} {staff ? "The deposit is paid in person, in cash or by Zelle." : `The deposit must be paid by credit or debit card (a ${b.cardFeePercent}% booking fee applies; you can avoid the fee by booking in person and paying in cash or by Zelle).`} The remaining balance must be paid in full prior to the event, failure to do so may result in the cancellation of your reservation, with the deposit being forfeited.<br /><br />Any additional services requested will be billed separately on the day of the event.</div>
          <div style={{ pointerEvents: locked || done ? "none" : undefined, opacity: locked ? 0.85 : 1 }}>
            <SignatureBox ref={sig2} label="Signature — I understand the deposit is non-refundable *" date={signedDate} height={120} />
          </div>

          <h2>Please initial each item</h2>
          {b.policies.map((t, i) => (
            <div key={i}>
              <div className="item">
                <input className="ini" type="text" maxLength={4} placeholder="Init." aria-label={`Initials for item ${i + 1}`} value={initials[i] ?? ""}
                  onChange={(e) => setInitials((a) => a.map((x, j) => (j === i ? e.target.value : x)))} />
                <div>{t}</div>
              </div>
              {i === b.policies.length - 1 && <div className="sched">{b.schedule.map((x, j) => <p key={j}>{x}</p>)}</div>}
            </div>
          ))}

          <h2>Signature</h2>
          <label>Parent/Guardian Name *</label>
          <input type="text" value={v.parent_name_p2 ?? ""} onChange={set("parent_name_p2")} />
          <div style={{ pointerEvents: locked || done ? "none" : undefined, opacity: locked ? 0.85 : 1 }}>
            <SignatureBox ref={sig1} label="Signature (draw with your finger or mouse)" date={signedDate} />
          </div>
          </fieldset>
          {staff ? staffPart() : (<>
          <div className="warn">Paying the deposit does <b>not</b> confirm your booking yet. Your booking stays <b>pending</b> until you receive our confirmation e-mail (within {b.confirmWithinHours} hours). Please do not send out invitations until then.</div>
          {err && <div className="err">{err}</div>}
          {payUrl ? (
            <div className="thanks"><h2>Almost done - pay your deposit</h2><p>Your form is saved. Tap the button below to pay the <b>{usd(cfg.cardTotalCents)}</b> deposit ({usd(b.depositCents)} + {b.cardFeePercent}% booking fee) on Stripe&apos;s secure page. Your time slot is not held until the payment goes through.</p>
              <p><a href={payUrl} style={{ display: "inline-block", background: "var(--c-primary)", color: "#fff", padding: "14px 26px", borderRadius: 10, fontWeight: "bold", textDecoration: "none", fontSize: 18 }}>Pay {usd(cfg.cardTotalCents)} by card</a></p></div>
          ) : (
            <button type="submit" className="send" disabled={!!busy}>{busy || sendTxt}</button>
          )}
          </>)}
          <p className="note" style={{ textAlign: "center" }}>Questions? Call {c.phone} or e-mail {c.email}</p>
        </form>
      </div>
      {miss.length > 0 && (
        <div className="missbox"><b>Please fill in:</b><br />{miss.map((m) => <div key={m}>&bull; {m}</div>)}<button type="button" onClick={() => setMiss([])}>OK</button></div>
      )}
    </div>
  );
}
