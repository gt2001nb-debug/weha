"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type SigHandle = { inked: () => boolean; png: () => string };

// Finger/mouse signature box. iPad-safe: blocks Safari's scroll/long-press on the box,
// resizes on rotate, and Clear swaps in a brand-new canvas (full reset).
const Pad = forwardRef<SigHandle, { height?: number }>(function Pad({ height = 150 }, ref) {
  const cv = useRef<HTMLCanvasElement>(null);
  const inked = useRef(false);
  useImperativeHandle(ref, () => ({
    inked: () => inked.current,
    png: () => {
      const o = document.createElement("canvas");
      o.width = 360; o.height = 110;
      const x = o.getContext("2d")!;
      x.fillStyle = "#fff"; x.fillRect(0, 0, 360, 110);
      if (cv.current) x.drawImage(cv.current, 0, 0, 360, 110);
      return o.toDataURL("image/png");
    },
  }));
  useEffect(() => {
    const c = cv.current!;
    const ctx = c.getContext("2d")!;
    let drawing = false, last = { x: 0, y: 0 };
    const size = () => {
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const img = inked.current ? c.toDataURL() : null;
      c.width = r.width * dpr; c.height = r.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111";
      if (img) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, r.width, r.height); im.src = img; }
    };
    const pt = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => { drawing = true; last = pt(e); c.setPointerCapture(e.pointerId); e.preventDefault(); };
    const move = (e: PointerEvent) => {
      if (!drawing) return;
      const p = pt(e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      last = p; inked.current = true; e.preventDefault();
    };
    const up = () => { drawing = false; };
    const stop = (e: Event) => e.preventDefault();
    size();
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    ["pointerup", "pointercancel", "pointerleave"].forEach((t) => c.addEventListener(t, up));
    ["touchstart", "touchmove"].forEach((t) => c.addEventListener(t, stop, { passive: false }));
    window.addEventListener("resize", size);
    window.addEventListener("orientationchange", size);
    return () => {
      window.removeEventListener("resize", size);
      window.removeEventListener("orientationchange", size);
    };
  }, []);
  return <canvas ref={cv} className="sig" style={{ height }} />;
});

export const SignatureBox = forwardRef<SigHandle, { label: string; date: string; height?: number }>(function SignatureBox({ label, date, height }, ref) {
  const [gen, setGen] = useState(0);
  return (
    <div>
      <label>{label}</label>
      <Pad key={gen} ref={ref} height={height} />
      <div className="sigbar">
        <span>Date: {date}</span>
        <button type="button" onClick={() => setGen((g) => g + 1)}>Clear</button>
      </div>
    </div>
  );
});
