import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent, type MutableRefObject, type RefObject } from "react";
import { Chip, Empty, IconBtn, Kbd, Seg } from "../../components/ui";
import { NAV } from "../../logic/data";
import "../../styles/admin.css";

type Props = { v: any };

/* Cmd+K. Search with a scope switch, grouped results, and a highlight that
   glides to the selected row as the arrow keys move it. Selection, scopes,
   recents and every result's action live in PulseLogic (palSel is not exposed,
   so the selected row is read off the style string each item carries). */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const isOn = (s: unknown) => (typeof s === "string" && /accent-line|inset 2px 0 0/.test(s) ? "true" : "false");
const keep = (e: MouseEvent) => e.preventDefault(); // clicks keep focus in the search box

const SEARCH = "m21 21-4.3-4.3 M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0";
const X = "M6 6l12 12 M18 6 6 18";
const SPARK = "M12 3v3 M12 18v3 M4.5 12h3 M16.5 12h3 M6.7 6.7l2.1 2.1 M15.2 15.2l2.1 2.1 M17.3 6.7l-2.1 2.1 M8.8 15.2l-2.1 2.1";
const RECENT = "M12 7v5l3.4 2 M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9";

const Ico = ({ d, size = 14, sw = 1.7 }: { d: string; size?: number; sw?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Moves the highlight onto the row marked data-on="true"; scrolls it into view after a key press. */
function useGlide(box: RefObject<HTMLElement>, thumb: RefObject<HTMLElement>, mode: string, kb: MutableRefObject<boolean>) {
  const lastMode = useRef<string | null>(null);
  const place = useRef(() => {});
  place.current = () => {
    const root = box.current;
    const t = thumb.current;
    if (!root || !t) return;
    const on = root.querySelector<HTMLElement>('[data-on="true"]');
    if (!on) {
      t.style.opacity = "0";
      return;
    }
    let x = 0;
    let y = 0;
    let n: HTMLElement | null = on;
    while (n && n !== root) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent as HTMLElement | null;
    }
    // A new list (typing into an empty box, or a new scope) places the highlight without a slide.
    const jump = lastMode.current !== mode;
    if (jump) t.style.transition = "none";
    t.style.width = on.offsetWidth + "px";
    t.style.height = on.offsetHeight + "px";
    t.style.borderRadius = getComputedStyle(on).borderRadius;
    t.style.transform = `translate(${x}px, ${y}px)`;
    t.style.opacity = "1";
    if (jump) {
      void t.offsetWidth;
      t.style.transition = "";
      lastMode.current = mode;
    }
    if (kb.current) {
      kb.current = false;
      on.scrollIntoView({ block: "nearest" });
    }
  };
  useLayoutEffect(() => place.current());
  useEffect(() => {
    const root = box.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place.current());
    ro.observe(root);
    return () => ro.disconnect();
  }, []);
}

export default function CommandPalette({ v }: Props) {
  const q = !!v.hasQuery;
  const box = useRef<HTMLDivElement>(null);
  const hl = useRef<HTMLSpanElement>(null);
  const kb = useRef(false);
  const scopes = list(v.palScopes);
  const scope = String(scopes.find((s) => /background:var\(--pill-bg\)/.test(String(s.style)))?.label || "All");
  useGlide(box, hl, (q ? "q:" : "home:") + scope, kb);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Tab") kb.current = true;
    v.onQueryKey?.(e);
  };

  const raw = String(v.palPageLabel || "");
  const navHit = (NAV as any[]).find((n) => n && n.page && String(n.page).toLowerCase() === raw.toLowerCase());
  const pageName = String(navHit?.label || sentence(raw));
  const results = list(v.results);

  return (
    <div className="ad-pal-wrap" onClick={v.closePalette}>
      <div className="ad-pal" role="dialog" aria-modal="true" aria-label="Search and commands" onClick={v.stop}>
        <div className="ad-pal-search">
          <Ico d={SEARCH} size={18} sw={1.9} />
          <input value={v.query ?? ""} onChange={v.setQuery} onKeyDown={onKey} autoFocus placeholder="Search records, work, agents and actions" aria-label="Search" />
          {q && (
            <IconBtn label="Clear search" onMouseDown={keep} onClick={v.clearQuery}>
              <Ico d={X} size={11} sw={2.6} />
            </IconBtn>
          )}
          <button type="button" className="ad-pal-esc" onClick={v.closePalette} aria-label="Close">
            <Kbd>esc</Kbd>
          </button>
        </div>

        {q && (
          <div className="ad-pal-scopes" onMouseDown={keep}>
            <Seg
              size="sm"
              label="Search in"
              value={scope}
              onPick={(id) => scopes.find((s) => s.label === id)?.pick?.()}
              items={scopes.map((s) => ({ id: String(s.label), label: s.label, count: s.count }))}
            />
          </div>
        )}

        <div className="ad-pal-body" ref={box}>
          <span ref={hl} className="ad-pal-hl" aria-hidden="true" />

          {!q && (
            <>
              <section className="ad-pal-sec" style={{ "--i": 0 } as CSSProperties}>
                <div className="ad-pal-sec-head">
                  <span>On this page</span>
                  <Chip tone="accent">{pageName}</Chip>
                </div>
                <div className="ad-pal-tiles">
                  {list(v.palPage).map((p) => (
                    <button key={p.title} type="button" className="ad-pal-tile" data-on={isOn(p.style)} onMouseDown={keep} onClick={p.open} onMouseEnter={p.hover}>
                      <span className="ad-pal-icon">
                        <Ico d={p.icon} />
                      </span>
                      <span className="ad-pal-text">
                        <b>{p.title}</b>
                        <small>{p.meta}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="ad-pal-sec" style={{ "--i": 1 } as CSSProperties}>
                <div className="ad-pal-sec-head">
                  <span>Frequently used</span>
                </div>
                <div className="ad-pal-chips">
                  {list(v.palFrequent).map((f) => (
                    <button key={f.title} type="button" className="ad-pal-chip" data-on={isOn(f.style)} onMouseDown={keep} onClick={f.open} onMouseEnter={f.hover}>
                      <Ico d={f.icon} size={13} sw={1.8} />
                      {f.title}
                      <small>{f.count}</small>
                    </button>
                  ))}
                </div>
              </section>

              {v.palHasRecent && (
                <section className="ad-pal-sec" style={{ "--i": 2 } as CSSProperties}>
                  <div className="ad-pal-sec-head">
                    <span>Recent</span>
                    <button type="button" className="ad-pal-clear" onMouseDown={keep} onClick={v.palClearRecent}>
                      Clear
                    </button>
                  </div>
                  {list(v.palRecentRows).map((r) => (
                    <button key={r.title} type="button" className="ad-pal-row" data-on={isOn(r.rowStyle)} onMouseDown={keep} onClick={r.open} onMouseEnter={r.hover}>
                      <span className="ad-pal-icon">
                        <Ico d={r.icon || RECENT} size={13} />
                      </span>
                      <span className="ad-pal-text">
                        <b>{r.title}</b>
                      </span>
                      <span className="ad-pal-enter">
                        <Kbd>↵</Kbd>
                      </span>
                      <span className="ad-pal-when">{r.when}</span>
                    </button>
                  ))}
                </section>
              )}

              <section className="ad-pal-sec" style={{ "--i": 3 } as CSSProperties}>
                <div className="ad-pal-sec-head">
                  <span>Jump to</span>
                </div>
                <div className="ad-pal-chips">
                  {list(v.palJump).map((j) => (
                    <button key={j.title} type="button" className="ad-pal-chip" data-on={isOn(j.style)} onMouseDown={keep} onClick={j.open} onMouseEnter={j.hover}>
                      <Ico d={j.icon} size={13} sw={1.8} />
                      {j.title}
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}

          {q && (
            <>
              <button type="button" className="ad-pal-row is-ask" data-on={isOn(v.askRowStyle)} onMouseDown={keep} onClick={v.askHelios} onMouseEnter={v.hoverAsk}>
                <span className="ad-pal-icon">
                  <Ico d={SPARK} size={14} sw={1.8} />
                </span>
                <span className="ad-pal-text">
                  <b>Ask Helios</b>
                  <small>{v.askPreview}</small>
                </span>
                <Kbd>⌘↵</Kbd>
              </button>
              {results.map((g, gi) => (
                <section key={g.group} className="ad-pal-sec" style={{ "--i": gi } as CSSProperties}>
                  <div className="ad-pal-sec-head">
                    <span>{g.group}</span>
                    <span className="ad-pal-count">{g.count}</span>
                  </div>
                  {list(g.items).map((r, i) => (
                    <button
                      key={`${i}|${r.pre}${r.match}${r.post}`}
                      type="button"
                      className="ad-pal-row"
                      data-on={isOn(r.rowStyle)}
                      onMouseDown={keep}
                      onClick={r.open}
                      onMouseEnter={r.hover}
                    >
                      <span className="ad-pal-icon">
                        <Ico d={r.icon} />
                      </span>
                      <span className="ad-pal-text">
                        <b>
                          {r.pre}
                          {r.match && <mark>{r.match}</mark>}
                          {r.post}
                        </b>
                        <small>{r.meta}</small>
                      </span>
                      {r.hint && <Chip>{sentence(r.hint)}</Chip>}
                      <span className="ad-pal-enter">
                        <Kbd>↵</Kbd>
                      </span>
                    </button>
                  ))}
                </section>
              ))}
              {v.noResults && (
                <Empty
                  icon={<Ico d={SEARCH} size={18} sw={1.9} />}
                  title="Nothing you can see matches that"
                  sub="Results are filtered to your grants. Press ⌘↵ to ask Helios instead."
                />
              )}
            </>
          )}
        </div>

        <footer className="ad-pal-foot">
          <span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            to move
          </span>
          <span>
            <Kbd>↵</Kbd>
            to open
          </span>
          <span>
            <Kbd>esc</Kbd>
            to close
          </span>
          <span>
            <Kbd>⌘↵</Kbd>
            ask Helios
          </span>
          <span className="ui-spacer" />
          <span>{sentence(v.palFooter)}</span>
        </footer>
      </div>
    </div>
  );
}
