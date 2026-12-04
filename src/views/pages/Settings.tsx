import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import BrandLogo from "../../components/BrandLogo";
import { markOf } from "../../components/brandMarks";
import { createPortal } from "react-dom";
import { Btn, Card, Chip, Menu, PageHead, SearchField, SectionHead, Seg, Stat, type Tone } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { ADMIN_CARDS, ADMIN_CHOICES, INTEGRATIONS } from "../../logic/data";
import { plural } from "../../ops/selectors";
import { actions, useOps } from "../../ops/store";
import { Sim } from "../../ops/ui";
import "../../styles/ops.css";
import { css } from "../../runtime/template";
import PeoplePanel, { Toggle } from "./PeoplePanel";
import "../../styles/admin.css";

type Props = { v: any };

/* Settings. A settings nav on the left (the groups and areas in v.admin.groups;
   the top-bar tabs narrow it to one group, the field above it finds a setting by
   name) and the open area on the right: its header, a stat row, then the area's
   own controls. Switches write through v.admin in PulseLogic. Values picked or
   typed here (ADMIN_CHOICES in data.js says how each row is changed) and the list
   of what changed are kept for the session. VAT and Demo data write to the store.
   Integrations are described, never connected. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\bai\b/gi, "AI").replace(/\bid\b/gi, "ID");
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

function SettingsNav({ groups, active, onFind }: { groups: any[]; active: string; onFind: (row: string | null) => void }) {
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
                  {c.hasBadge && !m.row && <Chip tone={toneOfStyle(c.navBadgeStyle)}>{c.badge}</Chip>}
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

/* Nothing is connected. Each card says what the tool would do here and what is still unchecked. */
function IntegrationsPanel({ openData }: { openData: () => void }) {
  const cards = INTEGRATIONS as { id: string; name: string; status: "simulated" | "proposed"; label: string; does: string; unverified: string }[];
  const count = (s: string) => cards.filter((c) => c.status === s).length;
  return (
    <>
      <Card>
        <div className="ad-stats" style={{ "--n": 3 } as CSSProperties}>
          <Stat label="Connected for real" value={0} />
          <Stat label="Simulated" value={count("simulated")} />
          <Stat label="Proposed" value={count("proposed")} />
        </div>
      </Card>
      <div className="ad-ints">
        {cards.map((it, i) => {
          const mark = markOf(it.id);
          return (
            <Card key={it.id} className="ad-int" style={{ "--i": i } as CSSProperties}>
              <div className="ad-int-body">
                <div className="ad-int-top">
                  <span className="ad-int-pair" role="img" aria-label={it.name + ", not connected"}>
                    <span className="ad-int-tile is-pulse">
                      <Ico d={PULSE} size={18} sw={1.9} />
                    </span>
                    <span className="ad-int-wire is-neutral">
                      <i />
                    </span>
                    <span className="ad-int-tile has-logo" style={{ background: mark?.tile }}>
                      <BrandLogo tool={it.id} size={22} />
                    </span>
                  </span>
                  <Sim>{it.status === "simulated" ? "Simulated" : "Proposed"}</Sim>
                </div>
                <div className="ad-int-name">
                  <b>{it.name}</b>
                  <Chip tone={it.status === "simulated" ? "info" : "warn"} dot>
                    {it.label}
                  </Chip>
                </div>
                <p className="ad-int-blurb">{it.does}</p>
                <p className="ad-int-blurb">Still to verify: {it.unverified}</p>
              </div>
              <div className="ad-int-foot">
                <Btn size="sm" onClick={openData}>
                  See in Records
                </Btn>
                <span>Nothing is sent or charged</span>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

const VAT_RATES = [
  { id: "0.23", label: "23%" },
  { id: "0.135", label: "13.5%" },
  { id: "0.09", label: "9%" },
];

function VatPanel({ record }: { record: Record_ }) {
  const rate = useOps().data.vatRate;
  const say = (r: number) => +(r * 100).toFixed(1) + "%";
  const set = (next: number) => {
    if (next === rate || !actions.setVat(next)) return;
    record("VAT rate", "VAT on new quotations", say(rate), say(next), () => actions.setVat(rate));
  };
  return (
    <Card title="VAT on new quotations" meta={`Currently ${say(rate)}`}>
      <Seg label="VAT rate" value={String(rate)} onPick={(id) => set(Number(id))} items={VAT_RATES} />
      <p className="ad-int-blurb">Quotations already drafted keep the rate they were drafted with. Confirm the right rate for each kind of work with your accountant.</p>
    </Card>
  );
}

function ResetPanel() {
  const { data } = useOps();
  const [asking, setAsking] = useState(false);
  const [, setLog] = usePersist<Change[]>("settings.log", []);
  return (
    <Card title="Reset demo records" meta={`${plural(data.jobs.length, "job")}, ${plural(data.customers.length, "customer")} and ${plural(data.activity.length, "activity entry", "activity entries")} in this browser`}>
      <p className="ad-int-blurb">Puts every record back to the starting story on Thursday 12 November at 09:00. Anything you added or changed in this browser is lost and cannot be recovered.</p>
      <div className="ad-int-foot">
        {asking ? (
          <>
            <Btn
              variant="danger"
              onClick={() => {
                actions.reset();
                setLog([]);
                setAsking(false);
              }}
            >
              Yes, reset everything
            </Btn>
            <Btn variant="ghost" onClick={() => setAsking(false)}>
              Keep my changes
            </Btn>
          </>
        ) : (
          <Btn variant="secondary" onClick={() => setAsking(true)}>
            Reset demo records
          </Btn>
        )}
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
            <div key={r.label + "|" + i} data-row={r.label} className={cls("ad-row", flash === r.label && "is-flash", link && "is-link")} style={{ "--i": i } as CSSProperties} onClick={link || undefined}>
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

/* The one control an area leads with: it opens People, where access is set. */
function Hero({ p, openPeople }: { p: any; openPeople: (() => void) | null }) {
  const action = String(p.heroAction || "");
  return (
    <Card className="ad-hero">
      <span className="ad-hero-icon">
        <Ico d={SPARK} size={17} sw={1.8} />
      </span>
      <div className="ad-hero-text">
        <h3>{sentence(p.heroLabel)}</h3>
        <p>{String(p.heroText || "")}</p>
      </div>
      {action && (
        <Btn variant="secondary" onClick={() => openPeople?.()} disabled={!openPeople} title={openPeople ? undefined : "Show all settings areas to open People"}>
          {action}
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
  const special = !!(p.isPeople || p.isIntegrations || p.isAppearance || p.isVat);
  const tags = list(card?.tags).map(String);
  const nums = tags.map((t) => NUM_TAG.exec(t)).filter((m): m is RegExpExecArray => !!m);
  const showStats = !special && nums.length >= 2;
  // Appearance, People and Integrations count their own things below, so their card tags are not repeated.
  const chipTags = p.isAppearance || p.isPeople || p.isIntegrations || p.isVat ? [] : showStats ? tags.filter((t) => !NUM_TAG.test(t)) : tags;

  /* What changed this session: every pick, edit and switch lands here, shows in a
     toast with Undo where it can be undone, and is listed on the Audit log area. */
  const [log, setLog] = usePersist<Change[]>("settings.log", []);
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
  const peopleCard = cards.find((c) => /people/i.test(String(c.title)));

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
      />

      <div className="ad-set">
        <SettingsNav groups={groups} active={String(p.title || "")} onFind={setFlash} />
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
          {p.isIntegrations && <IntegrationsPanel openData={() => v.notify?.go?.("Records", { recSection: "data" })} />}
          {p.isVat && <VatPanel record={record} />}
          {p.isReset && <ResetPanel />}
          {p.hasHero && <Hero p={p} openPeople={peopleCard?.open || null} />}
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
              <span>{p.audit}</span>
              {card?.footer && (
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
            <small>Saved for this session.</small>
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
