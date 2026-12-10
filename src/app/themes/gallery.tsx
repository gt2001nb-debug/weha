"use client";
import { useCallback, useEffect, useState } from "react";

type Photo = { id: string; title: string; src: string; w: number | null; h: number | null };
type Data = {
  store: { name: string; phone: string; email: string };
  branding: { colors: { primary: string; text: string; header: string; background: string }; fontHeading: string; fontBody: string };
  title: string;
  subtitle: string;
  photos: Photo[];
};

export default function ThemesGallery() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/themes")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: Data) => {
        setData(d);
        document.title = `${d.title} | ${d.store.name}`;
        const s = document.documentElement.style;
        s.setProperty("--c-primary", d.branding.colors.primary);
        s.setProperty("--c-text", d.branding.colors.text);
        s.setProperty("--c-header", d.branding.colors.header);
        s.setProperty("--c-bg", d.branding.colors.background);
      })
      .catch(() => setError(true));
  }, []);

  const n = data?.photos.length ?? 0;
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  const cur = open !== null ? data?.photos[open] : undefined;

  return (
    <>
      <header className="hdr">
        <h1>{data?.title ?? "Party Themes"}</h1>
        {data?.subtitle && <p>{data.subtitle}</p>}
      </header>
      <main className="wrap">
        {error && <p className="msg">Sorry, the pictures couldn&apos;t load. Please try again in a minute.</p>}
        {!data && !error && <p className="msg">Loading pictures…</p>}
        {data && n === 0 && <p className="msg">New theme pictures are coming soon.</p>}
        {data && n > 0 && (
          <div className="grid">
            {data.photos.map((p, i) => (
              <button key={p.id} className="card" onClick={() => setOpen(i)} aria-label={`Open ${p.title}`}>
                <img src={p.src} alt={p.title} loading="lazy" width={p.w ?? undefined} height={p.h ?? undefined} />
                <span>{p.title}</span>
              </button>
            ))}
          </div>
        )}
      </main>
      {data && (
        <p className="foot">
          Questions about a theme? Call <a href={`tel:${data.store.phone.replace(/[^\d+]/g, "")}`}>{data.store.phone}</a> or
          email <a href={`mailto:${data.store.email}`}>{data.store.email}</a>.
        </p>
      )}
      {cur && (
        <div className="lb" role="dialog" aria-label={cur.title} onClick={() => setOpen(null)}>
          <img src={cur.src} alt={cur.title} onClick={(e) => e.stopPropagation()} />
          <div className="cap">{cur.title}</div>
          <button className="x" onClick={() => setOpen(null)} aria-label="Close">×</button>
          {n > 1 && (
            <>
              <button className="prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous">‹</button>
              <button className="next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next">›</button>
            </>
          )}
        </div>
      )}
    </>
  );
}
