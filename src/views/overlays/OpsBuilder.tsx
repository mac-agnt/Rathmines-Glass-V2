import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Btn, IconBtn } from "../../components/ui";
import "../../styles/admin.css";

type Props = { v: any };

/* The automation builder (workflow, schedule or teach an agent), shown while
   v.builder.open. Describe it, let Pulse build the steps, adjust any step, then
   save. Text, steps and save live in PulseLogic; a step's edited wording is kept
   here until the dialog closes. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\benglish\b/g, "English");
};
const toneOf = (c: unknown) => {
  const s = String(c ?? "");
  return s.includes("--accent") ? "accent" : s.includes("--warn") ? "warn" : "neutral";
};
const FLOW = "M18.5 8.5A5 5 0 0 0 8.9 7.3 3.8 3.8 0 0 0 6 14.6 M8 17.5l3.2 3.2 M11.2 20.7l3.2-3.2 M11.2 20.7V9.6";
const PULSE = "M2 12h4l2.5-6 3.5 12 3-8 2 2h5";

export default function OpsBuilder({ v }: Props) {
  const b = v.builder || {};
  const blocks = list(b.blocks);
  const [leaving, setLeaving] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const latest = useRef(b);
  latest.current = b;
  const editingRef = useRef<string | null>(null);
  editingRef.current = editing;

  const leave = (fn?: () => void) => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => fn?.(), 180);
  };

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || editingRef.current) return;
      setLeaving(true);
      window.setTimeout(() => latest.current.close?.(), 180);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const startEdit = (blk: any) => {
    blk.edit?.();
    setEditing(blk.label);
    setDraft(edits[blk.label] ?? String(blk.value ?? ""));
  };
  const commit = () => {
    if (editing) {
      const text = draft.trim();
      setEdits((x) => ({ ...x, [editing]: text || x[editing] || "" }));
    }
    setEditing(null);
  };
  const onEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setEditing(null);
    }
  };

  return (
    <div className={leaving ? "ad-modal is-leaving" : "ad-modal"} role="dialog" aria-modal="true" aria-labelledby="ops-builder-title">
      <div className="ad-modal-scrim" onClick={() => leave(b.close)} />
      <div className="ad-dialog" onClick={v.stop}>
        <header className="ad-dialog-head">
          <span className="ad-dialog-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={FLOW} />
            </svg>
          </span>
          <div>
            <h2 id="ops-builder-title">{b.title}</h2>
            {b.hint && <p>{sentence(b.hint)}</p>}
          </div>
          <IconBtn label="Close" onClick={() => leave(b.close)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12 M18 6 6 18" />
            </svg>
          </IconBtn>
        </header>

        <div className="ad-dialog-body">
          <label className="ad-field">
            <span>Describe it in your own words.</span>
            <textarea className="ad-textarea" value={b.text ?? ""} onChange={b.setText} rows={3} placeholder={b.placeholder} autoFocus />
          </label>
          {list(b.examples).length > 0 && (
            <div className="ad-ops-examples">
              <span>Try</span>
              {list(b.examples).map((e) => (
                <button key={e.label} type="button" className="ad-pill" onClick={e.use}>
                  {e.label}
                </button>
              ))}
            </div>
          )}
          <Btn
            variant={b.generated ? "secondary" : "primary"}
            className="ad-ops-build"
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={PULSE} />
              </svg>
            }
            onClick={b.generate}
          >
            {b.generateLabel}
          </Btn>

          {b.generated && (
            <section className="ad-plan" aria-label="Steps Pulse built">
              <div className="ad-plan-head">
                <b>Pulse built this. Change any step.</b>
                <span>{blocks.length} steps</span>
              </div>
              <ol className="ad-steps">
                {blocks.map((blk, i) => {
                  const open = editing === blk.label;
                  return (
                    <li key={blk.label} className={"ad-step is-" + toneOf(blk.labelColor)} style={{ "--i": i } as CSSProperties}>
                      <span className="ad-step-dot">{i + 1}</span>
                      <div className="ad-step-body">
                        <span className="ad-step-label">{sentence(blk.label)}</span>
                        {open ? (
                          <input
                            className="ad-input"
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={onEditKey}
                            onBlur={commit}
                            aria-label={sentence(blk.label)}
                            autoFocus
                          />
                        ) : (
                          <b>{edits[blk.label] || blk.value}</b>
                        )}
                        {blk.note && !open && <small>{blk.note}</small>}
                      </div>
                      {open ? (
                        <Btn variant="primary" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={commit}>
                          Done
                        </Btn>
                      ) : (
                        <Btn variant="ghost" size="sm" onClick={() => startEdit(blk)}>
                          Edit
                        </Btn>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>

        <footer className="ad-dialog-foot">
          <span title={b.footer}>{b.footer}</span>
          <Btn onClick={() => leave(b.close)}>Cancel</Btn>
          <Btn variant="primary" onClick={() => leave(b.save)}>
            {b.saveLabel}
          </Btn>
        </footer>
      </div>
    </div>
  );
}
