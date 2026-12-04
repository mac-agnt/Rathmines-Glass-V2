import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Btn, IconBtn, Seg } from "../../components/ui";
import { css } from "../../runtime/template";
import "../../styles/admin.css";

type Props = { v: any };

/* The Home background picker, shown while v.bgGallery.open. Categories, tiles,
   uploads, drag and drop and paste all run through v.bgGallery (PulseLogic). */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const UPLOAD = "M12 16V5 M7.5 9.5 12 5l4.5 4.5 M4.5 19h15";
const PHOTO = "M4 16.5V6.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z M4 16l5-5 4.5 4.5 M14 13.5l2.5-2.5L20 14 M15.5 8.5h.01";

export default function BackgroundGallery({ v }: Props) {
  const g = v.bgGallery || {};
  const cats = list(g.cats);
  const active = String(cats.find((c) => /background:var\(--accent\)/.test(String(c.style)))?.label || cats[0]?.label || "");
  const tiles = list(g.tiles);
  const [leaving, setLeaving] = useState(false);
  const latest = useRef(g);
  latest.current = g;

  const leave = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => latest.current.close?.(), 180);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setLeaving(true);
      window.setTimeout(() => latest.current.close?.(), 180);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return (
    <div className={leaving ? "ad-modal is-center is-leaving" : "ad-modal is-center"} role="dialog" aria-modal="true" aria-labelledby="bg-gallery-title">
      <div className="ad-modal-scrim" onClick={leave} />
      <div className="ad-dialog ad-bg">
        <header className="ad-dialog-head">
          <span className="ad-bg-now" aria-hidden="true">
            <span style={css(g.heroStyle)} />
          </span>
          <div>
            <h2 id="bg-gallery-title">Home background</h2>
            <p>Now showing {g.currentName}</p>
          </div>
          <label className="ui-btn is-secondary ad-upload">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={UPLOAD} />
            </svg>
            Upload
            <input type="file" accept="image/*" onChange={g.onUpload} aria-label="Upload a photo" />
          </label>
          <IconBtn label="Close" onClick={leave}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12 M18 6 6 18" />
            </svg>
          </IconBtn>
        </header>

        <div className="ad-bg-cats">
          <Seg
            label="Background category"
            value={active}
            onPick={(id) => cats.find((c) => c.label === id)?.pick?.()}
            items={cats.map((c) => ({ id: String(c.label), label: c.label, count: c.count }))}
          />
        </div>

        <div
          className={g.dragging ? "ad-bg-area is-drag" : "ad-bg-area"}
          onPointerMove={g.onMove}
          onPointerLeave={g.onLeave}
          onDragOver={g.onDragOver}
          onDragLeave={g.onDragLeave}
          onDrop={g.onDrop}
        >
          <span style={css(g.spotStyle)} />
          <div className="ad-bg-grid" key={active}>
            {g.isPhotos && (
              <label className="ad-bg-add">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={PHOTO} />
                </svg>
                <b>Add a photo</b>
                <small>{g.dropHint}</small>
                <input type="file" accept="image/*" onChange={g.onUpload} aria-label="Add a photo" />
              </label>
            )}
            {tiles.map((t, i) => (
              <button key={t.id || t.name} type="button" className={t.on ? "ad-bg-tile is-on" : "ad-bg-tile"} style={{ "--i": i } as CSSProperties} aria-pressed={!!t.on} onClick={t.pick}>
                <span className="ad-bg-thumb">
                  <span style={css(t.thumbStyle)} />
                  {t.on && (
                    <span className="ad-bg-check" aria-hidden="true">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 12.5 4.5 4.5L19 7.5" />
                      </svg>
                    </span>
                  )}
                </span>
                <span className="ad-bg-name">{t.name}</span>
              </button>
            ))}
          </div>
        </div>

        <footer className="ad-dialog-foot">
          <span>Applies to the Home canvas. Saved for you only.</span>
          <Btn variant="primary" onClick={leave}>
            Done
          </Btn>
        </footer>
      </div>
    </div>
  );
}
