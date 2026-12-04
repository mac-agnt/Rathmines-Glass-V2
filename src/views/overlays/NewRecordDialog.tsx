import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Btn, IconBtn, Seg } from "../../components/ui";
import LiveMap from "../../components/LiveMap";
import { PLACES } from "../../components/geo";
import "../../styles/records.css";

type Props = { v: any };

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
/* The map template's thumbnail is a real map of the two Dublin locations. */
const MAP_THUMB = Object.entries(PLACES).map(([name, at]) => ({ key: name, name, at, color: "var(--tc, var(--accent))" }));

/** A tiny drawing of how a template lays its data out, tinted by --tc. */
function Thumb({ kind }: { kind: string }) {
  const three = [0, 1, 2];
  switch (kind) {
    case "grid":
    case "gallery":
      return (
        <span className="rc-m rc-m-quad">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={kind === "gallery" && i === 0 ? "is-strong" : undefined} />
          ))}
        </span>
      );
    case "card":
      return (
        <span className="rc-m">
          <span className="rc-m-row">
            <i className="rc-m-av" />
            <span className="rc-m" style={{ flex: 1, gap: 5 }}>
              <i className="is-strong" style={{ width: "70%" }} />
              <i style={{ width: "45%" }} />
            </span>
          </span>
        </span>
      );
    case "timeline":
      return (
        <span className="rc-m">
          <span className="rc-m-line">
            <i style={{ left: "8%" }} />
            <i style={{ left: "48%" }} />
            <i style={{ left: "88%" }} />
          </span>
        </span>
      );
    case "kanban":
      return (
        <span className="rc-m rc-m-cols">
          <span>
            <i className="is-strong" style={{ minHeight: 14 }} />
            <i />
          </span>
          <span>
            <i />
          </span>
          <span>
            <i className="is-strong" style={{ minHeight: 14 }} />
          </span>
        </span>
      );
    case "checklist":
      return (
        <span className="rc-m">
          {three.map((i) => (
            <span key={i} className="rc-m-row">
              <i className="rc-m-box" />
              <i />
            </span>
          ))}
        </span>
      );
    case "ledger":
      return (
        <span className="rc-m">
          {three.map((i) => (
            <span key={i} className="rc-m-row">
              <i />
              <i className="rc-m-val is-strong" />
            </span>
          ))}
        </span>
      );
    case "invoice":
      return (
        <span className="rc-m">
          <i className="is-strong" style={{ width: "60%" }} />
          <i />
          <i />
          <i className="is-strong" style={{ width: "35%", alignSelf: "flex-end" }} />
        </span>
      );
    case "document":
      return (
        <span className="rc-m rc-m-split">
          <span>
            <i className="is-strong" style={{ width: "80%" }} />
            <i />
            <i style={{ width: "90%" }} />
          </span>
          <i />
        </span>
      );
    case "map":
      return (
        <span className="rc-m rc-m-map">
          <LiveMap compact label="Map of your locations" places={MAP_THUMB} />
        </span>
      );
    case "schedule":
      return (
        <span className="rc-m rc-m-week">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} className={i === 3 || i === 9 ? "is-strong" : undefined} />
          ))}
        </span>
      );
    default:
      return (
        <span className="rc-m">
          {three.map((i) => (
            <i key={i} className={i === 0 ? "is-strong" : undefined} />
          ))}
        </span>
      );
  }
}

/* New record: name it, pick a category, pick a layout. Every field and action
   writes through v.newRec (PulseLogic); this only adds the enter and leave motion. */
export default function NewRecordDialog({ v }: Props) {
  const n = v.newRec || {};
  const [leaving, setLeaving] = useState(false);
  const gone = useRef(false);
  const leave = (fn?: () => void) => {
    if (gone.current) return;
    gone.current = true;
    setLeaving(true);
    window.setTimeout(() => fn?.(), 170);
  };
  const close = () => leave(n.close);
  const save = () => leave(n.save);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const cats = list(n.cats);
  // The logic marks the chosen category through its pill style.
  const cat = cats.find((c) => /pill-bg/.test(String(c.style || "")))?.label || cats[0]?.label || "";
  const tpls = list(n.templates);

  return (
    <div className={leaving ? "rc-modal is-leaving" : "rc-modal"}>
      <div className="rc-modal-scrim" onClick={close} />
      <div className="rc-modal-wash" aria-hidden="true" />
      <div className="rc-dialog" role="dialog" aria-modal="true" aria-labelledby="rc-newrec-title">
        <header className="rc-dialog-head">
          <div>
            <h2 id="rc-newrec-title">New record</h2>
            <p>Name it, then pick how it reads.</p>
          </div>
          <IconBtn label="Close" onClick={close}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12 M18 6 6 18" />
            </svg>
          </IconBtn>
        </header>

        <div className="rc-dialog-body">
          <label className="rc-label" htmlFor="rc-newrec-name">
            Record name
          </label>
          <input
            id="rc-newrec-name"
            className="rc-input"
            value={n.name ?? ""}
            onChange={n.setName}
            placeholder="For example, heritage survey checklist"
            autoFocus
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
          />

          <div className="rc-dialog-sec">
            <span className="rc-label">How the data is displayed</span>
            {cats.length > 0 && (
              <Seg size="sm" label="Template category" value={cat} onPick={(id) => cats.find((c) => c.label === id)?.pick?.()} items={cats.map((c) => ({ id: c.label, label: c.label }))} />
            )}
          </div>

          <div className="rc-tpls" role="radiogroup" aria-label="Layout">
            {tpls.map((t, i) => (
              <button
                key={t.label}
                type="button"
                role="radio"
                aria-checked={!!t.picked}
                className={t.picked ? "rc-tpl is-on" : "rc-tpl"}
                style={{ "--i": i } as CSSProperties}
                onClick={t.pick}
              >
                <span className="rc-tpl-thumb">
                  {t.picked && (
                    <span className="rc-tpl-check">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                  )}
                  <Thumb kind={String(t.kind || "")} />
                </span>
                <span className="rc-tpl-text">
                  <b>{t.label}</b>
                  <small>{t.note}</small>
                </span>
              </button>
            ))}
          </div>
        </div>

        <footer className="rc-dialog-foot">
          <span>{n.footer}</span>
          <Btn onClick={close}>Cancel</Btn>
          <Btn variant="primary" onClick={save}>
            Add record
          </Btn>
        </footer>
      </div>
    </div>
  );
}
