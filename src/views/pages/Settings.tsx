import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import BrandLogo from "../../components/BrandLogo";
import { markOf } from "../../components/brandMarks";
import { createPortal } from "react-dom";
import { Btn, Card, Chip, Menu, PageHead, SearchField, SectionHead, Stat, type Tone } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { ADMIN_CARDS, ADMIN_CHOICES, NOTIFY } from "../../logic/data";
import { css } from "../../runtime/template";
import PeoplePanel, { Toggle } from "./PeoplePanel";
import "../../styles/admin.css";

type Props = { v: any };

/* Settings. A settings nav on the left (the groups and areas in v.admin.groups;
   the top-bar tabs narrow it to one group, the field above it finds a setting by
   name) and the open area on the right: its header, a stat row, then the area's
   own controls. Switches write through v.admin in PulseLogic. Values picked or
   typed here (ADMIN_CHOICES in data.js says how each row is changed), integration
   actions and the list of what changed are kept for the session. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\bai\b/gi, "AI").replace(/\bid\b/gi, "ID");
};
const toneOfVar = (c: unknown): Tone => {
  const s = String(c ?? "");
  return s.includes("--bad") ? "bad" : s.includes("--warn") ? "warn" : s.includes("--ok") ? "ok" : "neutral";
};
const toneOfStyle = (s: unknown): Tone => {
  const t = String(s ?? "");
  return t.includes("--ok-soft") ? "ok" : t.includes("--warn-soft") ? "warn" : t.includes("--bad-soft") ? "bad" : "neutral";
};
const NUM_TAG = /^([€£$]?\d[\d.,]*[k%]?)\s+(.+)$/i;
const CLOCK = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 8v4l3 1.8";
const LOCK = "M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3";
const ARROW = "M5 12h14 M13 6l6 6-6 6";
const CHECK = "m5 12.5 4.5 4.5L19 7.5";
const SPARK = "M12 3v3 M12 18v3 M4.5 12h3 M16.5 12h3 M6.7 6.7l2.1 2.1 M15.2 15.2l2.1 2.1 M17.3 6.7l-2.1 2.1 M8.8 15.2l-2.1 2.1";
const PULSE = "M2 12h4l2.5-6 3.5 12 3-8 2 2h5";
const CHEV = "M6 9.5l6 6 6-6";
const PEN = "M4 20h4L19 9l-4-4L4 16v4Z M13.5 6.5l4 4";
const PAUSE = "M9 5.5v13 M15 5.5v13";
const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

/** One thing changed in Settings this session. */
type Change = { id: string; area: string; label: string; from: string; to: string; at: string };
type Record_ = (area: string, label: string, from: string, to: string, undo?: () => void) => void;
const CHOICES = ADMIN_CHOICES as unknown as Record<string, string[] | "text" | undefined>;
const SEARCH = (ADMIN_CARDS as unknown as { title: string; blurb: string; tags?: string[]; rows?: (string | boolean)[][] }[]).map((c) => ({
  title: c.title,
  text: (c.title + " " + c.blurb + " " + (c.tags || []).join(" ")).toLowerCase(),
  rows: (c.rows || []).map((r) => String(r[0])),
}));
/** What an integration looks like after it is connected or synced here. */
type IntFix = { connected?: boolean; wasBad?: boolean; synced?: string };
const clockNow = () => new Date().toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit", hour12: false });

const Ico = ({ d, size = 14, sw = 1.8, color }: { d: string; size?: number; sw?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || "currentColor"} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** A thumb that glides to whichever child carries data-on="true". Measured from layout, so entrance transforms don't skew it. */
function useGlide(box: RefObject<HTMLElement>, thumb: RefObject<HTMLElement>, key: string) {
  const placed = useRef(false);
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
    if (!placed.current) t.style.transition = "none";
    t.style.width = on.offsetWidth + "px";
    t.style.height = on.offsetHeight + "px";
    t.style.transform = `translate(${x}px, ${y}px)`;
    t.style.opacity = "1";
    if (!placed.current) {
      void t.offsetWidth;
      t.style.transition = "";
      placed.current = true;
    }
  };
  useLayoutEffect(() => {
    place.current();
    // When the nav scrolls inside its card, bring a newly opened area into view.
    const root = box.current;
    const sc = root?.parentElement;
    const on = root?.querySelector<HTMLElement>('[data-on="true"]');
    if (!root || !sc || !on) return;
    const top = root.offsetTop + on.offsetTop;
    const bottom = top + on.offsetHeight;
    if (sc.scrollHeight > sc.clientHeight) {
      if (top < sc.scrollTop + 8) sc.scrollTop = Math.max(0, top - 8);
      else if (bottom > sc.scrollTop + sc.clientHeight - 8) sc.scrollTop = bottom - sc.clientHeight + 8;
    }
    // On narrow pages the nav is one sideways row.
    const left = root.offsetLeft + on.offsetLeft;
    const right = left + on.offsetWidth;
    if (sc.scrollWidth > sc.clientWidth) {
      if (left < sc.scrollLeft + 8) sc.scrollLeft = Math.max(0, left - 8);
      else if (right > sc.scrollLeft + sc.clientWidth - 8) sc.scrollLeft = right - sc.clientWidth + 8;
    }
  }, [key]);
  useEffect(() => {
    const root = box.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place.current());
    ro.observe(root);
    return () => ro.disconnect();
  }, []);
}

/* ── the settings nav ──────────────────────────────────────────────────── */

function SettingsNav({ groups, active, fixedInts, onFind }: { groups: any[]; active: string; fixedInts: boolean; onFind: (row: string | null) => void }) {
  const box = useRef<HTMLElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  // An area matches on its own name and blurb, or on the name of a setting inside it.
  const hit = (title: string): { row: string | null } | null => {
    if (!needle) return { row: null };
    const c = SEARCH.find((x) => x.title === title);
    if (!c) return null;
    if (c.text.includes(needle)) return { row: null };
    const row = c.rows.find((r) => r.toLowerCase().includes(needle));
    return row ? { row } : null;
  };
  const shown = groups
    .map((g) => ({ ...g, cards: list(g.cards).map((c) => ({ c, m: hit(String(c.title)) })).filter((x) => x.m) }))
    .filter((g) => g.cards.length);
  const first = shown[0]?.cards[0];
  useGlide(box, thumb, active + "|" + needle + "|" + groups.map((g) => g.label + list(g.cards).length).join(","));
  return (
    <Card className="ad-snav">
      <div className="ad-snav-find">
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Find a setting"
          onKeyDown={(e) => {
            if (e.key === "Enter" && needle && first) {
              first.c.open?.();
              onFind(first.m!.row);
              setQ("");
            } else if (e.key === "Escape") setQ("");
          }}
        />
      </div>
      <nav ref={box} className="ad-snav-list" aria-label="Settings areas">
        <span ref={thumb} className="ad-snav-thumb" aria-hidden="true" />
        {shown.map((g) => (
          <div key={g.label} className="ad-snav-group">
            <div className="ad-snav-label">
              <span>{sentence(g.label)}</span>
              <span>{needle ? g.cards.length : g.count}</span>
            </div>
            {g.cards.map(({ c, m }: { c: any; m: { row: string | null } }) => {
              const on = c.title === active;
              const stale = fixedInts && /integration/i.test(String(c.title));
              return (
                <button
                  key={c.title}
                  type="button"
                  className={cls("ad-snav-item", m.row && "has-hint")}
                  data-on={on ? "true" : "false"}
                  aria-current={on ? "page" : undefined}
                  onClick={() => {
                    c.open?.();
                    onFind(needle ? m.row : null);
                    setQ("");
                  }}
                  style={{ "--c": c.tint } as CSSProperties}
                  title={c.blurb}
                >
                  <Ico d={c.icon} size={16} sw={1.7} />
                  <span className="ad-snav-text">
                    {c.title}
                    {m.row && <small>{m.row}</small>}
                  </span>
                  {c.hasBadge && !stale && !m.row && <Chip tone={toneOfStyle(c.navBadgeStyle)}>{c.badge}</Chip>}
                </button>
              );
            })}
          </div>
        ))}
        {needle && !shown.length && <p className="ad-snav-none">No setting matches “{q.trim()}”.</p>}
      </nav>
    </Card>
  );
}

/* ── area panels ───────────────────────────────────────────────────────── */

function AppearancePanel({ a }: { a: any }) {
  return (
    <>
      {list(a?.groups).map((g, gi) => (
        <section key={g.label}>
          <SectionHead title={`${g.label} themes`} meta={`${list(g.cards).length} to choose from`} />
          <div className="ad-themes">
            {list(g.cards).map((t, i) => (
              <button key={t.label} type="button" className={t.on ? "ad-theme is-on" : "ad-theme"} style={{ "--i": gi * 4 + i } as CSSProperties} aria-pressed={!!t.on} onClick={t.pick}>
                <span style={{ display: "block", ...(css(t.mockStyle) || {}) }}>
                  <span style={css(t.barStyle)} />
                  <span style={css(t.cardMockStyle)} />
                  <span style={css(t.dotStyle)} />
                  <span style={css(t.lineStyle)} />
                </span>
                <span className="ad-theme-name">
                  {t.label}
                  {t.on && <Ico d={CHECK} size={14} sw={2.4} />}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function IntegrationsPanel({ m, fixes, setFix, record, onReconnected }: {
  m: any;
  fixes: Record<string, IntFix>;
  setFix: (name: string, f: IntFix) => void;
  record: Record_;
  onReconnected: (name: string) => void;
}) {
  const cards = list(m?.cards);
  const [busy, setBusy] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const tones = cards.map((it) => (fixes[it.name]?.connected ? "ok" : toneOfStyle(it.statusStyle)));
  const count = (t: Tone) => tones.filter((x) => x === t).length;
  const stats: [string, number, Tone | undefined][] = [
    ["Connected", count("ok"), "ok"],
    ["Read or write only", count("warn"), "warn"],
    ["Disconnected", count("bad"), "bad"],
    ["Not connected", count("neutral"), undefined],
  ];
  const run = (it: any, tone: Tone) => {
    if (busy) return;
    setBusy(it.name);
    timers.current.push(
      window.setTimeout(() => {
        setBusy(null);
        const at = clockNow();
        if (tone === "bad" || tone === "neutral") {
          setFix(it.name, { connected: true, wasBad: tone === "bad", synced: at });
          record("Integrations", it.name, String(it.status), "connected");
          if (tone === "bad") onReconnected(it.name);
        } else setFix(it.name, { ...fixes[it.name], synced: at });
      }, 1100),
    );
  };
  return (
    <>
      <Card>
        <div className="ad-stats" style={{ "--n": 4 } as CSSProperties}>
          {stats.map(([label, n, tone]) => (
            <Stat key={label} label={label} value={<span key={n} className="ad-bump">{n}</span>} tone={n ? tone : undefined} />
          ))}
        </div>
      </Card>
      <div className="ad-ints">
        {cards.map((it, i) => {
          const tone = tones[i];
          const fix = fixes[it.name];
          const on = /background:var\(--accent\)/.test(String(it.toggleTrackStyle));
          const tint = /;color:([^;]+)/.exec(String(it.appTileStyle))?.[1]?.trim() || "var(--ink)";
          const working = busy === it.name;
          const action = tone === "bad" ? "Reconnect" : tone === "neutral" ? "Connect" : "Sync now";
          return (
            <Card key={it.name} className="ad-int" style={{ "--i": i } as CSSProperties}>
              <div className="ad-int-body">
                <div className="ad-int-top">
                  <span className="ad-int-pair" role="img" aria-label={it.pairTitle}>
                    <span className="ad-int-tile is-pulse">
                      <Ico d={PULSE} size={18} sw={1.9} />
                    </span>
                    <span className={"ad-int-wire is-" + tone} style={{ "--d": i * 240 + "ms" } as CSSProperties}>
                      <i />
                    </span>
                    {/* The tool's own logo on its own tile colour when we hold it (components/brandMarks.tsx); its drawn glyph otherwise. */}
                    <span className={markOf(String(it.name)) ? "ad-int-tile has-logo" : "ad-int-tile"} style={{ background: markOf(String(it.name))?.tile }}>
                      {markOf(String(it.name)) ? <BrandLogo tool={String(it.name)} size={22} /> : <Ico d={it.glyph} size={18} sw={1.7} color={tint} />}
                    </span>
                  </span>
                  <Toggle on={on} onChange={it.toggle} label={(on ? "Pause " : "Enable ") + it.name} />
                </div>
                <div className="ad-int-name">
                  <b>{it.name}</b>
                  <Chip tone={tone} dot>
                    {fix?.connected ? "connected" : it.status}
                  </Chip>
                </div>
                <p className="ad-int-sync">
                  <Ico d={CLOCK} size={12} sw={1.9} />
                  {fix?.synced ? `Synced at ${fix.synced}` : it.lastSync}
                </p>
                <p className="ad-int-blurb">{it.blurb}</p>
                <div className="ad-int-tags">
                  {it.auth && it.auth !== "—" && <Chip>{it.auth}</Chip>}
                  {list(it.scopes).map((sc) => (
                    <Chip key={sc.label}>{sc.label}</Chip>
                  ))}
                </div>
              </div>
              <div className="ad-int-foot">
                <Btn size="sm" variant={tone === "bad" ? "danger" : tone === "neutral" ? "primary" : "secondary"} disabled={working} onClick={() => run(it, tone)}>
                  {working && <span className="ad-spin" aria-hidden="true" />}
                  {working ? (tone === "bad" ? "Reconnecting" : tone === "neutral" ? "Connecting" : "Syncing") : action}
                </Btn>
                <span>{fix?.connected && tone === "ok" && it.usage === "—" ? "Ready to use" : it.usage}</span>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function HealthPanel({ h }: { h: any }) {
  if (!h) return null;
  const bars = list(h.bars);
  return (
    <Card title="Open issues" meta={h.summary}>
      <div className="ad-health">
        <div className="ad-health-bars" role="img" aria-label={h.summary}>
          {bars.map((b, i) => (
            <i key={i} className={i === bars.length - 1 ? "is-now" : undefined} style={{ height: b.h, "--i": i } as CSSProperties} title={`${b.value} open`} />
          ))}
        </div>
        <div className="ad-health-sev">
          {list(h.severity).map((s) => {
            const t = toneOfVar(s.bg);
            return <Stat key={s.label} label={s.label} value={s.count} note={`${s.pct} of issues`} tone={t === "bad" || t === "warn" ? t : undefined} />;
          })}
        </div>
      </div>
    </Card>
  );
}

function IssuesCard({ issues, label }: { issues: any[]; label: string }) {
  // Kept for the session, so a fixed issue stays fixed when you come back to Data health.
  const [done, setDone] = usePersist<Record<string, boolean>>("settings.issues.done", {});
  return (
    <Card pad={false} className="ad-issues" title={sentence(label)} meta={`${issues.length} kinds of issue, each with its fix`}>
      <div className="ui-table" style={{ "--cols": "minmax(0,1fr) 76px 172px" } as CSSProperties}>
        <div className="ui-tr is-head">
          <span>Issue</span>
          <span className="ad-hide-sm" style={{ textAlign: "right" }}>Records</span>
          <span />
        </div>
        {issues.map((it, i) => (
          <div key={it.title} className="ui-tr" style={{ "--i": i } as CSSProperties}>
            <span className="ui-td">
              <span className="ad-issue">
                <i style={{ background: it.dot }} />
                <span>
                  <b>{it.title}</b>
                  <small>{it.fix}</small>
                </span>
              </span>
            </span>
            <span className="ui-td is-num ad-hide-sm">{it.count}</span>
            <span className="ui-td is-end">
              {done[it.title] ? (
                <Chip tone="ok" dot>
                  Done
                </Chip>
              ) : (
                <Btn size="sm" variant={toneOfVar(it.dot) === "bad" ? "primary" : "secondary"} onClick={() => setDone((d) => ({ ...d, [it.title]: true }))}>
                  {it.action}
                </Btn>
              )}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* A settings list. A row is a switch, a value you pick from a menu, a value you
   type, or a fact. ADMIN_CHOICES decides which; nothing looks editable unless it is. */
function RowsCard({ rows, label, area, record, flash, onLink }: { rows: any[]; label: string; area: string; record: Record_; flash: string | null; onLink: (label: string) => (() => void) | null }) {
  const [values, setValues] = usePersist<Record<string, string>>("settings.values", {});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!flash) return;
    box.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(flash)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [flash]);
  const save = (r: any, key: string, from: string, to: string) => {
    const next = to.trim();
    setEditing(null);
    if (!next || next === from) return;
    setValues((x) => ({ ...x, [key]: next }));
    record(area, String(r.label), from, next, () => setValues((x) => ({ ...x, [key]: from })));
  };
  return (
    <Card pad={false} title={sentence(label)}>
      <div ref={box}>
        {rows.map((r, i) => {
          const key = area + "|" + r.label;
          const how = CHOICES[String(r.label)];
          const value = values[key] ?? String(r.value ?? "");
          const edited = value !== String(r.value ?? "");
          const on = r.trackBg === "var(--accent)";
          const note = !r.hasNote ? "" : /^(on|off)$/i.test(String(r.note)) || !on ? (on ? "On" : "Off") : String(r.note);
          const link = !r.isValue && !r.isToggle ? onLink(String(r.label)) : null;
          return (
            <div key={r.label} data-row={r.label} className={cls("ad-row", flash === r.label && "is-flash", link && "is-link")} style={{ "--i": i } as CSSProperties} onClick={link || undefined}>
              <span className="ad-row-text">
                <b>{r.label}</b>
                {note && <small key={note}>{note}</small>}
              </span>
              {r.isToggle && (
                <Toggle
                  on={on}
                  label={r.label}
                  onChange={() => {
                    r.toggle?.();
                    record(area, String(r.label), on ? "On" : "Off", on ? "Off" : "On");
                  }}
                />
              )}
              {r.isValue && Array.isArray(how) && (
                <Menu
                  label={String(r.label)}
                  align="end"
                  items={how.map((o) => ({ label: o, icon: o === value ? <Ico d={CHECK} size={13} sw={2.4} /> : <span className="ad-blank" />, onSelect: () => save(r, key, value, o) }))}
                  trigger={(open, toggle) => (
                    <button type="button" className={cls("ad-val", edited && "is-edited")} aria-haspopup="menu" aria-expanded={open} aria-label={`${r.label}: ${value}. Change`} onClick={toggle}>
                      <span>{value}</span>
                      <Ico d={CHEV} size={12} sw={2.2} />
                    </button>
                  )}
                />
              )}
              {r.isValue && how === "text" &&
                (editing === key ? (
                  <form
                    className="ad-val-edit"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save(r, key, value, draft);
                    }}
                  >
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setEditing(null);
                        }
                      }}
                      aria-label={String(r.label)}
                    />
                    <Btn size="sm" type="button" variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Btn>
                    <Btn size="sm" type="submit" variant="primary" disabled={!draft.trim() || draft.trim() === value}>
                      Save
                    </Btn>
                  </form>
                ) : (
                  <button
                    type="button"
                    className={cls("ad-val", edited && "is-edited")}
                    aria-label={`${r.label}: ${value}. Edit`}
                    onClick={() => {
                      setDraft(value);
                      setEditing(key);
                    }}
                  >
                    <span>{value}</span>
                    <Ico d={PEN} size={12} sw={1.9} />
                  </button>
                ))}
              {r.isValue && !how && (
                <span className="ad-row-value" title={value}>
                  {value}
                </span>
              )}
              {link && (
                <span className="ad-row-go" aria-hidden="true">
                  <Ico d={ARROW} size={14} sw={2} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* The one big control an area leads with. Pause every agent is a real switch;
   the terminology one edits the words in place; the access one goes to People. */
function Hero({ p, record, openPeople }: { p: any; record: Record_; openPeople: (() => void) | null }) {
  const [paused, setPaused] = usePersist<boolean>("settings.agentsPaused", false);
  const [terms, setTerms] = usePersist<Record<string, string>>("settings.terms", {});
  const [editing, setEditing] = useState(false);
  const action = String(p.heroAction || "");
  const isPause = /pause/i.test(action);
  const isTerms = /terminolog/i.test(action);
  const pairs = isTerms ? Array.from(String(p.heroText).matchAll(/(\w+) reads as (\w+)/g)).map((m) => [m[1], m[2]] as [string, string]) : [];
  const word = (from: string, to: string) => terms[from] ?? to;
  const text = isPause && paused
    ? "Nothing new starts until you resume. Anything that was mid-run is holding at its current step."
    : pairs.length
      ? pairs.map(([a, b]) => `${a} reads as ${word(a, b)}`).join(", and ") + ", everywhere in the interface, including what Helios says back to you."
      : String(p.heroText || "");
  const run = () => {
    if (isPause) {
      setPaused(!paused);
      record(String(p.title), "Every agent", paused ? "Paused" : "Running", paused ? "Running" : "Paused", () => setPaused(paused));
    } else if (isTerms) setEditing((e) => !e);
    else openPeople?.();
  };
  return (
    <Card className={cls("ad-hero", isPause && paused && "is-warn")}>
      <span className="ad-hero-icon">
        <Ico d={isPause && paused ? PAUSE : SPARK} size={17} sw={1.8} />
      </span>
      <div className="ad-hero-text">
        <h3>{isPause && paused ? "Every agent is paused" : sentence(p.heroLabel)}</h3>
        <p>{text}</p>
        {editing && (
          <div className="ad-terms">
            {pairs.map(([a, b]) => (
              <label key={a}>
                <span>{a} reads as</span>
                <input
                  value={word(a, b)}
                  onChange={(e) => setTerms((t) => ({ ...t, [a]: e.target.value }))}
                  onBlur={(e) => {
                    const next = e.target.value.trim() || b;
                    setTerms((t) => ({ ...t, [a]: next }));
                    if (next !== b) record(String(p.title), a + " reads as", b, next);
                  }}
                  aria-label={`${a} reads as`}
                />
              </label>
            ))}
          </div>
        )}
      </div>
      {action && (
        <Btn variant={isPause && paused ? "primary" : "secondary"} onClick={run}>
          {isPause ? (paused ? "Resume agents" : action) : isTerms && editing ? "Done" : action}
        </Btn>
      )}
    </Card>
  );
}

/* ── the page ──────────────────────────────────────────────────────────── */

export default function Settings({ v }: Props) {
  const ad = v.admin || {};
  const p = ad.panel || {};
  const groups = list(ad.groups);
  const cards = groups.flatMap((g) => list(g.cards));
  const card = cards.find((c) => c.title === p.title);
  const special = !!(p.isPeople || p.isIntegrations || p.isAppearance || p.isDataHealth);
  const tags = list(card?.tags).map(String);
  const nums = tags.map((t) => NUM_TAG.exec(t)).filter((m): m is RegExpExecArray => !!m);
  const showStats = !special && nums.length >= 2;
  // Appearance, People and Integrations count their own things below, so their card tags are not repeated.
  const chipTags = p.isAppearance || p.isPeople || p.isIntegrations ? [] : showStats ? tags.filter((t) => !NUM_TAG.test(t)) : tags;

  /* What changed this session: every pick, edit and switch lands here, shows in a
     toast with Undo where it can be undone, and is listed on the Audit log area. */
  const [log, setLog] = usePersist<Change[]>("settings.log", []);
  const [fixes, setFixes] = usePersist<Record<string, IntFix>>("settings.ints", {});
  const [toast, setToast] = useState<{ text: string; undo?: () => void; key: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 2200);
    return () => window.clearTimeout(id);
  }, [flash]);
  const record: Record_ = (area, label, from, to, undo) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    setLog((l) => [{ id, area, label, from, to, at: clockNow() }, ...l].slice(0, 40));
    setToast({
      text: `${label}: ${to}`,
      key: Date.now(),
      undo: undo && (() => {
        undo();
        setLog((l) => l.filter((c) => c.id !== id));
        setToast(null);
      }),
    });
  };
  const fixedBad = Object.values(fixes).filter((f) => f.wasBad).length;
  const peopleCard = cards.find((c) => /people/i.test(String(c.title)));
  const urgent = list(ad.urgent)
    .map((u) => (/integration/i.test(String(u.label)) ? { ...u, count: String(Math.max(0, Number(u.count) - fixedBad)) } : u))
    .filter((u) => Number(u.count) !== 0);
  // Reconnecting here also clears the matching item in the top-bar island and the inbox.
  const onReconnected = (name: string) => {
    const need = (NOTIFY.needs as { key: string; title: string; approval?: string }[]).find((n) => n.title.toLowerCase().includes(name.toLowerCase()));
    if (need) v.notify?.resolve?.(need.key, need.approval);
  };

  /* Change history opens the Audit log area. If the top-bar tabs have narrowed
     the nav to another group, clear that first, then open it on the next pass. */
  const auditCard = cards.find((c) => /audit/i.test(String(c.title)));
  const pendingAudit = useRef(false);
  useEffect(() => {
    if (pendingAudit.current && auditCard) {
      pendingAudit.current = false;
      auditCard.open?.();
    }
  });
  const openHistory = () => {
    if (auditCard) return auditCard.open?.();
    const narrowed = list(v.contextNav).find((t) => t.active);
    if (narrowed) {
      pendingAudit.current = true;
      narrowed.go?.();
    }
  };

  let head: ReactNode = null;
  if (p.title) {
    head = (
      <header className="ad-pane-head">
        <span className="ad-pane-icon" style={{ color: p.tint }}>
          <Ico d={p.icon} size={19} sw={1.7} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h2>{p.title}</h2>
          {p.blurb && <p>{p.blurb}</p>}
          {chipTags.length > 0 && (
            <div className="ad-pane-tags">
              {chipTags.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </div>
          )}
        </div>
      </header>
    );
  }

  return (
    <div className="ui-page ad-settings">
      <PageHead
        title="Settings"
        sub={`How Pulse is set up for ${ad.company || "the business"}: people, permissions, systems and governance.`}
        actions={
          <Btn icon={<Ico d={CLOCK} size={14} sw={1.8} />} onClick={openHistory}>
            Change history
            {log.length > 0 && <span className="ad-count">{log.length}</span>}
          </Btn>
        }
      >
        {urgent.length > 0 && (
          <div className="ad-alerts">
            {urgent.map((u, i) => {
              const tone = toneOfVar(u.dot) === "bad" ? "bad" : "warn";
              return (
                <button key={u.label} type="button" className={"ad-alert is-" + tone} style={{ "--i": i } as CSSProperties} onClick={u.go}>
                  <i aria-hidden="true" />
                  <b>{u.count}</b>
                  <span>{u.label}</span>
                  <Ico d={ARROW} size={12} sw={2.2} />
                </button>
              );
            })}
          </div>
        )}
      </PageHead>

      <div className="ad-set">
        <SettingsNav groups={groups} active={String(p.title || "")} fixedInts={fixedBad > 0} onFind={setFlash} />
        <div className="ad-pane" key={String(p.title || "none")}>
          {head}
          {showStats && (
            <Card>
              <div className="ad-stats" style={{ "--n": nums.length } as CSSProperties}>
                {nums.map((m) => (
                  <Stat key={m[0]} label={sentence(m[2])} value={m[1]} />
                ))}
              </div>
            </Card>
          )}
          {p.isAppearance && <AppearancePanel a={p.appearance} />}
          {p.isPeople && <PeoplePanel v={v} />}
          {p.isIntegrations && <IntegrationsPanel m={p.integrations} fixes={fixes} setFix={(name, f) => setFixes((x) => ({ ...x, [name]: f }))} record={record} onReconnected={onReconnected} />}
          {p.isDataHealth && <HealthPanel h={p.health} />}
          {p.hasIssues && <IssuesCard issues={list(p.issues)} label={String(p.listLabel || "Issues found")} />}
          {p.hasHero && <Hero p={p} record={record} openPeople={peopleCard?.open || null} />}
          {/audit/i.test(String(p.title)) && log.length > 0 && (
            <Card pad={false} title="Changed this session" meta={`${log.length} ${log.length === 1 ? "change" : "changes"} under your name`}>
              <div>
                {log.map((c, i) => (
                  <div key={c.id} className="ad-row is-log" style={{ "--i": i } as CSSProperties}>
                    <span className="ad-row-text">
                      <b>{c.label}</b>
                      <small>{c.area}</small>
                    </span>
                    <span className="ad-log-diff">
                      <s>{c.from}</s>
                      <Ico d={ARROW} size={12} sw={2} />
                      <b>{c.to}</b>
                    </span>
                    <time>{c.at}</time>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {p.showGenericRows && (
            <RowsCard
              rows={list(p.rows)}
              label={String(p.listLabel || "Settings")}
              area={String(p.title)}
              record={record}
              flash={flash}
              onLink={(label) => (/another user|access/i.test(label) && peopleCard ? () => peopleCard.open?.() : null)}
            />
          )}
          {p.audit && (
            <footer className="ad-pane-foot">
              <Ico d={LOCK} size={13} sw={1.8} />
              <span>Every change here is written to the audit log under your name.</span>
              {card?.footer && !(fixedBad > 0 && p.isIntegrations) && (
                <>
                  <i className="ad-dotsep" />
                  <span>{card.footer}</span>
                </>
              )}
            </footer>
          )}
        </div>
      </div>
      {/* Portalled to the themed root: the page's entrance animation would trap a fixed element. */}
      {toast &&
        createPortal(
        <div className="ad-toast" role="status" key={toast.key}>
          <span className="ad-toast-mark">
            <Ico d={CHECK} size={12} sw={2.6} />
          </span>
          <span className="ad-toast-text">
            <b>{toast.text}</b>
            <small>Saved and written to the audit log.</small>
          </span>
          {toast.undo && (
            <Btn size="sm" variant="ghost" onClick={toast.undo}>
              Undo
            </Btn>
          )}
        </div>,
          document.querySelector("[data-theme]") || document.body,
        )}
    </div>
  );
}
