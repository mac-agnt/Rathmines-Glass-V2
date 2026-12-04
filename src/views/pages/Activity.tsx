import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import AgentFace from "../../components/AgentFace";
import { ActorFace } from "../../components/agent";
import { Avatar, Btn, Card, Chip, Empty, Menu, PageHead, SearchField, SectionHead, type MenuItem, type Tone } from "../../components/ui";
import { smooth } from "./metrics/charts";
import "../../styles/admin.css";

type Props = { v: any };

/* Activity. A KPI row, the three live streams (data arriving, people acting,
   agents working) and the audit trail underneath. The lens (Everything, People,
   Agents, Needs attention) comes from the top-bar tabs and the KPI tiles, both
   writing v.act through PulseLogic. Audit filters and export are local. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\bai\b/gi, "AI").replace(/\bid\b/gi, "ID");
};
const toneOfVar = (c: unknown): Tone => {
  const s = String(c ?? "");
  return s.includes("--bad") ? "bad" : s.includes("--warn") ? "warn" : s.includes("--ok") ? "ok" : s.includes("--accent") ? "accent" : "neutral";
};
const STATUS_TONE: Record<string, Tone> = { completed: "ok", working: "accent", failed: "bad", "awaiting approval": "warn" };
const statusTone = (s: unknown): Tone => STATUS_TONE[String(s)] || "neutral";
const AGENT_TONE: Record<string, Tone> = { working: "accent", complete: "neutral", waiting: "warn", thinking: "info", attention: "bad" };
const PEOPLE_TONE: Record<string, Tone> = { "active now": "ok", "in a record": "info", idle: "neutral", away: "warn" };
const widthOf = (style: unknown) => Number(/width:\s*([\d.]+)%/.exec(String(style ?? ""))?.[1] || 0);

const DOWNLOAD = "M12 4v11 M7 10l5 5 5-5 M5 20h14";
const ARROW = "M7 17 17 7 M8 7h9v9";
const CHEVRON = "m6 9 6 6 6-6";
const CLOCK = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 8v4l3 1.8";
const CHECK = "m5 12.5 4.5 4.5L19 7.5";

const Ico = ({ d, size = 14, sw = 1.9 }: { d: string; size?: number; sw?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

function download(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ── live sparkline: a seeded series that slides one step left on each tick ─ */

const hashOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
function rngOf(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SPARK_N = 16;
const SW = 96;
const SH = 34;
const STEP = (SW - 4) / (SPARK_N - 1);
const sy = (val: number) => 3 + (SH - 6) * (1 - val);

function LiveSpark({ seed, live }: { seed: string; live: boolean }) {
  const rand = useRef<(() => number) | null>(null);
  if (!rand.current) rand.current = rngOf(hashOf(seed));
  // Mean-reverting walk, so the line keeps moving without drifting off the card.
  const walk = (prev: number) => Math.max(0.08, Math.min(0.94, prev + (rand.current!() - 0.47) * 0.26 + (0.56 - prev) * 0.14));
  const [vals, setVals] = useState<number[]>(() => {
    const out = [0.34 + rand.current!() * 0.16];
    while (out.length < SPARK_N + 1) out.push(walk(out[out.length - 1]));
    return out;
  });
  const [slide, setSlide] = useState(false);
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setSlide(true), 2600 + (hashOf(seed) % 1400));
    return () => window.clearInterval(id);
  }, [live, seed]);
  useEffect(() => {
    if (!slide) return;
    const t = window.setTimeout(() => {
      setVals((vs) => vs.slice(1).concat(walk(vs[vs.length - 1])));
      setSlide(false);
    }, 640);
    return () => window.clearTimeout(t);
  }, [slide]);
  const clip = "sp" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const pts = vals.map((val, i) => [2 + i * STEP, sy(val)] as [number, number]);
  const line = smooth(pts);
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${SH} L${pts[0][0].toFixed(1)},${SH} Z`;
  const tip = sy(slide ? vals[SPARK_N] : vals[SPARK_N - 1]);
  const ease = "transform .62s cubic-bezier(.4,0,.2,1)";
  return (
    <svg className={live ? "ad-spark ad-spark-in is-live" : "ad-spark ad-spark-in"} viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <rect x="0" y="-2" width={SW - 2} height={SH + 4} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <g style={{ transform: slide ? `translateX(${-STEP}px)` : "none", transition: slide ? ease : "none" }}>
          <path d={area} className="ad-spark-area" />
          <path d={line} className="ad-spark-line" />
        </g>
      </g>
      <g style={{ transform: `translate(${SW - 2}px, ${tip}px)`, transition: ease }}>
        <circle r="5" className="ad-spark-ping" />
        <circle r="2.6" className="ad-spark-dot" />
      </g>
    </svg>
  );
}

/* ── KPI card ──────────────────────────────────────────────────────────── */

function Kpi({ k, i, tone, live, onPick, on }: { k: any; i: number; tone: Tone; live: boolean; onPick?: () => void; on?: boolean }) {
  const cls = ["ad-kpi", "is-" + tone, onPick && "is-click", on && "is-on"].filter(Boolean).join(" ");
  const body = (
    <>
      <span className="ad-kpi-top">
        <span>{k.label}</span>
        {onPick && (
          <span className="ad-kpi-go">
            <Ico d={ARROW} size={12} sw={2.2} />
          </span>
        )}
      </span>
      <span className="ad-kpi-mid">
        <b className="ad-kpi-value">{k.value}</b>
        <LiveSpark seed={String(k.label)} live={live} />
      </span>
      <span className="ad-kpi-hint">{k.hint}</span>
    </>
  );
  const style = { "--i": i } as CSSProperties;
  return onPick ? (
    <button type="button" className={cls} style={style} onClick={onPick} aria-pressed={!!on} title={on ? "Showing everything" : "Show only these"}>
      {body}
    </button>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/* ── keys that survive a new event arriving at the top ─────────────────── */

function useStableKeys(sigs: string[]): string[] {
  const mem = useRef<{ sigs: string[]; keys: string[]; n: number }>({ sigs: [], keys: [], n: 0 });
  const prev = mem.current;
  let n = prev.n;
  let keys: string[] | null = null;
  if (prev.sigs.length) {
    for (let s = 0; s <= Math.min(4, sigs.length) && !keys; s++) {
      const keep = sigs.length - s;
      if (keep <= 0 || keep > prev.sigs.length) continue;
      let same = true;
      for (let j = 0; j < keep; j++) {
        if (sigs[s + j] !== prev.sigs[j]) {
          same = false;
          break;
        }
      }
      if (same) {
        const fresh: string[] = [];
        for (let j = 0; j < s; j++) fresh.push("k" + n++);
        keys = fresh.concat(prev.keys.slice(0, keep));
      }
    }
  }
  if (!keys) keys = sigs.map(() => "k" + n++);
  const out = keys;
  const next = n;
  useLayoutEffect(() => {
    mem.current = { sigs, keys: out, n: next };
  });
  return out;
}

/** Rows that stay but move (a new one landed above them) glide to their new place. */
function useFlip(box: RefObject<HTMLElement>) {
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    root.querySelectorAll<HTMLElement>("[data-k]").forEach((el) => {
      const k = el.dataset.k || "";
      const top = el.offsetTop;
      next.set(k, top);
      const was = tops.current.get(k);
      if (!reduce && was !== undefined && Math.abs(was - top) > 1 && typeof el.animate === "function") {
        el.animate([{ transform: `translateY(${was - top}px)` }, { transform: "translateY(0)" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    });
    tops.current = next;
  });
}

/* ── a live stream ─────────────────────────────────────────────────────── */

function EventRow({ e, k, i }: { e: any; k: string; i: number }) {
  const tone = statusTone(e.status);
  const fresh = typeof e.style === "string" && e.style.includes("cardIn");
  const pct = Math.max(0, Math.min(100, parseFloat(String(e.progress)) || 0));
  return (
    <button type="button" className={"ad-ev" + (fresh ? " is-fresh" : "") + (fresh && tone === "bad" ? " is-bad" : "")} data-k={k} style={{ "--i": i } as CSSProperties} onClick={e.open}>
      <span className={"ad-ev-dot is-" + tone} aria-hidden="true" />
      <span className="ad-ev-main">
        <span className="ad-ev-top">
          <b>{e.title}</b>
          {e.showChip && <Chip tone={tone}>{e.status}</Chip>}
          <span className="ad-ev-time">{e.short}</span>
        </span>
        <span className="ad-ev-note">{e.note}</span>
        <span className="ad-ev-meta">
          <ActorFace name={String(e.actor || "Pulse")} size={18} state={e.isWorking ? "working" : undefined} />
          <span className="ad-ev-actor">{e.actor}</span>
          <span className="ad-ev-rel">{e.rel}</span>
          {e.isWorking && <span className="ad-ev-pct">{e.progress}</span>}
          <span className="ad-src" style={{ color: e.srcTint }}>
            {e.srcAbbr}
          </span>
        </span>
        {e.isWorking && (
          <span className="ad-ev-prog" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={e.title}>
            <i style={{ transform: `scaleX(${pct / 100})` }} />
          </span>
        )}
      </span>
    </button>
  );
}

function Lane({ col, i }: { col: any; i: number }) {
  const items = list(col.items);
  const keys = useStableKeys(items.map((e) => `${e.title}|${e.actor}|${e.rel}`));
  const body = useRef<HTMLDivElement>(null);
  useFlip(body);
  const live = col.state === "LIVE";
  return (
    <div className="ad-lane" onPointerEnter={col.enter} onPointerLeave={col.leave}>
      <Card
        pad={false}
        style={{ "--i": i } as CSSProperties}
        title={
          <span className="ad-lane-title">
            <span className="ad-lane-icon" style={{ color: col.tint }}>
              <Ico d={col.icon} size={14} sw={1.8} />
            </span>
            <span>
              <b>{col.title}</b>
              <small>{col.sub}</small>
            </span>
          </span>
        }
        actions={
          <span className={live ? "ad-live is-on" : "ad-live"} title={live ? "New events arrive here" : col.state === "HELD" ? "Held while you read" : "Live view paused"}>
            <i />
            {sentence(col.state)}
          </span>
        }
      >
        <div className="ad-lane-body" ref={body}>
          {items.map((e, k) => (
            <EventRow key={keys[k]} e={e} k={keys[k]} i={k} />
          ))}
          {col.empty && <Empty title="Nothing matching that filter" sub="Pick Everything in the top bar to see every stream." />}
        </div>
      </Card>
    </div>
  );
}

/* ── rosters for the Agents and People lenses ──────────────────────────── */

function AgentMate({ m, i }: { m: any; i: number }) {
  return (
    <button type="button" className="ui-card is-hover ad-mate" style={{ "--i": i } as CSSProperties} onClick={m.go}>
      <span className="ad-mate-top">
        <AgentFace shape={m.shape} state={m.state} tint={m.tint} size={"36"} />
        <span className="ad-mate-who">
          <b>{m.name}</b>
          <small>{m.preview}</small>
        </span>
        <Chip tone={AGENT_TONE[m.state] || "neutral"} dot>
          {m.stateLabel}
        </Chip>
      </span>
      <span className="ad-mate-foot">
        <span className="ui-bar">
          <i>
            <b style={{ width: widthOf(m.barStyle) + "%" }} />
          </i>
        </span>
        <span className="ad-mate-num">
          <b>{m.actions}</b>actions today
        </span>
      </span>
    </button>
  );
}

function PersonMate({ p, i, onPick }: { p: any; i: number; onPick: () => void }) {
  return (
    <button type="button" className="ui-card is-hover ad-mate" style={{ "--i": i } as CSSProperties} onClick={onPick} title={"Show " + p.name + " in the audit trail"}>
      <span className="ad-mate-top">
        <Avatar name={String(p.name)} size={36} />
        <span className="ad-mate-who">
          <b>{p.name}</b>
          <small>{p.role}</small>
        </span>
        <Chip tone={PEOPLE_TONE[p.stateLabel] || "neutral"} dot>
          {p.stateLabel}
        </Chip>
      </span>
      <span className="ad-mate-note">
        <span>{p.preview}</span>
        {p.waiting && <Chip tone="warn">{p.waitLabel}</Chip>}
      </span>
      <span className="ad-mate-foot">
        <span className="ui-bar">
          <i>
            <b style={{ width: widthOf(p.barStyle) + "%" }} />
          </i>
        </span>
        <span className="ad-mate-num">
          <b>{p.actions}</b>actions today
        </span>
      </span>
    </button>
  );
}

/* ── Needs attention: a triage queue, one job per row ──────────────────── */

function Triage({ a }: { a: any }) {
  const groups = list(a.triage).filter((g) => g.any);
  const total = groups.reduce((n, g) => n + list(g.rows).length, 0);
  return (
    <>
      <SectionHead title={a.heading} meta={total ? `${total} open, oldest first` : undefined} />
      {a.triageEmpty ? (
        <Card>
          <Empty icon={<Ico d={CHECK} size={18} sw={2.2} />} title="Nothing needs you" sub="No decisions are parked on you. The audit trail below still has everything." />
        </Card>
      ) : (
        <div className="ad-tri-groups">
          {groups.map((g, gi) => {
            const tone: Tone = g.key === "failed" ? "bad" : "warn";
            return (
              <Card key={g.key} pad={false} title={sentence(g.label)} meta={g.blurb} actions={<Chip tone={tone} dot>{g.count}</Chip>} style={{ "--i": gi } as CSSProperties}>
                {list(g.rows).map((r, i) => (
                  <div key={`${r.title}|${r.actor}|${r.rel}`} className="ad-tri-row" style={{ "--i": i } as CSSProperties}>
                    <span className={"ad-tri-dot is-" + tone} aria-hidden="true" />
                    <div style={{ minWidth: 0 }}>
                      <div className="ad-tri-top">
                        <b>{r.title}</b>
                        <Chip tone={tone}>{r.chip}</Chip>
                        <span className="ad-tri-wait">{r.waited}</span>
                      </div>
                      <p className="ad-tri-note">{r.note}</p>
                      <p className="ad-tri-why">{r.why}</p>
                      <div className="ad-tri-who">
                        <ActorFace name={String(r.actor || "Pulse")} size={20} />
                        <span>{r.actor}</span>
                        <i className="ad-dotsep" />
                        <span>{r.rel}</span>
                      </div>
                    </div>
                    <div className="ad-tri-act">
                      <Btn variant="primary" size="sm" onClick={r.open}>
                        {r.primary}
                      </Btn>
                      <Btn size="sm" onClick={r.open}>
                        {r.secondary}
                      </Btn>
                    </div>
                  </div>
                ))}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ── the page ──────────────────────────────────────────────────────────── */

type FilterKey = "who" | "sys" | "type" | "status";
const FILTER_OF: Record<string, FilterKey> = { Anyone: "who", "Any system": "sys", "Any type": "type", "Any status": "status" };

export default function Activity({ v }: Props) {
  const a = v.act || {};
  const streams = list(a.streams);
  const paused = streams.some((c) => c.state === "PAUSED") || /^resume/i.test(String(a.pauseLabel || ""));
  const kpis = a.genericLens ? list(a.kpis) : a.agentLens ? list(a.agentKpis) : a.peopleLens ? list(a.peopleKpis) : list(a.attentionKpis);
  const auditRef = useRef<HTMLDivElement>(null);

  // Audit filters, kept on the page. Event type reads off the stream an event sits in.
  const [flt, setFlt] = useState<Partial<Record<FilterKey, string>>>({});
  const streamOf = new Map<string, string>();
  streams.forEach((c) => list(c.items).forEach((e) => streamOf.set(`${e.title}|${e.actor}|${e.rel}`, String(c.title))));
  const valueOf = (key: FilterKey, r: any): string =>
    key === "who" ? r.actor : key === "sys" ? r.src : key === "status" ? r.status : streamOf.get(`${r.title}|${r.actor}|${r.rel}`) || "Other";
  const audit = list(a.audit);
  const active = (Object.keys(flt) as FilterKey[]).filter((k) => flt[k]);
  const rows = audit.filter((r) => active.every((k) => valueOf(k, r) === flt[k]));
  const rowKeys = useStableKeys(rows.map((r) => `${r.when}|${r.title}|${r.actor}`));
  const tableRef = useRef<HTMLDivElement>(null);
  useFlip(tableRef);

  const cols = list(a.auditCols).map(String);
  const exportCsv = () =>
    download("audit-log.csv", [cols.length ? cols : ["Time", "Event", "Person or agent", "Related record", "Source", "Status"], ...rows.map((r) => [r.when, r.title, r.actor, r.rel, r.src, r.status])]);

  const showPerson = (name: string) => {
    setFlt({ who: name });
    window.requestAnimationFrame(() => auditRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const kpiTone = (k: any): Tone => {
    const t = toneOfVar(k.dot);
    return t === "bad" ? (a.genericLens ? "warn" : "bad") : t === "warn" ? "warn" : "accent";
  };

  const filterMenu = (f: any) => {
    const key = FILTER_OF[String(f.label)];
    if (!key) {
      return (
        <span key={f.label} className="ad-range" title="Every event in this session falls inside this window">
          <Ico d={CLOCK} size={13} />
          {f.label}
        </span>
      );
    }
    const seen: string[] = [];
    audit.forEach((r) => {
      const val = valueOf(key, r);
      if (val && !seen.includes(val)) seen.push(val);
    });
    const cur = flt[key];
    if (cur && !seen.includes(cur)) seen.unshift(cur);
    const items: MenuItem[] = [
      { label: String(f.label), icon: !cur ? <Ico d={CHECK} size={12} sw={2.4} /> : undefined, onSelect: () => setFlt((x) => ({ ...x, [key]: undefined })) },
      "divider",
      ...seen.map((val) => ({
        label: key === "status" ? sentence(val) : val,
        icon: cur === val ? <Ico d={CHECK} size={12} sw={2.4} /> : undefined,
        onSelect: () => {
          f.pick?.();
          setFlt((x) => ({ ...x, [key]: val }));
        },
      })),
    ];
    return (
      <Menu
        key={f.label}
        label={String(f.label)}
        items={items}
        trigger={(open, toggle) => (
          <button type="button" className={cur ? "ad-filter is-set" : "ad-filter"} aria-expanded={open} aria-haspopup="menu" onClick={toggle}>
            {cur ? (key === "status" ? sentence(cur) : cur) : f.label}
            <svg className="ad-chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d={CHEVRON} />
            </svg>
          </button>
        )}
      />
    );
  };

  return (
    <div className="ui-page ad-activity">
      <PageHead
        title="Activity"
        sub={a.subhead}
        actions={
          <>
            <Btn on={paused} aria-pressed={paused} icon={<Ico d={a.pauseIcon || "M9 5.5v13 M15 5.5v13"} />} onClick={a.togglePause}>
              {a.pauseLabel}
            </Btn>
            <Btn variant="solid" icon={<Ico d={DOWNLOAD} sw={2} />} onClick={exportCsv}>
              Export audit log
            </Btn>
          </>
        }
      />

      <section className="ad-kpis" aria-label="Activity at a glance">
        {kpis.map((k, i) => (
          <Kpi key={a.genericLens ? "all:" + k.label : k.label} k={k} i={i} tone={kpiTone(k)} live={!paused} onPick={a.genericLens ? k.pick : undefined} on={a.genericLens && k.valueColor === "var(--on-accent)"} />
        ))}
      </section>

      {a.agentLens && (
        <>
          <SectionHead title={a.heading} meta={`${list(a.roster).length} agents, busiest first`} />
          <div className="ad-roster">
            {list(a.roster).map((m, i) => (
              <AgentMate key={m.name} m={m} i={i} />
            ))}
          </div>
        </>
      )}

      {a.peopleLens && (
        <>
          <SectionHead title={a.heading} meta="Most active first. Pick someone to see their trail." />
          <div className="ad-roster">
            {list(a.peopleRoster).map((p, i) => (
              <PersonMate key={p.name} p={p} i={i} onPick={() => showPerson(String(p.name))} />
            ))}
          </div>
        </>
      )}

      {a.attentionLens && <Triage a={a} />}

      {a.showLanes && (
        <>
          <SectionHead title={a.genericLens ? a.heading : "Live events"} meta="Hover a stream to hold it while you read." />
          <div className="ad-lanes" style={{ "--n": Math.max(1, streams.length) } as CSSProperties}>
            {streams.map((col, i) => (
              <Lane key={col.title} col={col} i={i} />
            ))}
          </div>
        </>
      )}

      <div ref={auditRef} style={{ scrollMarginTop: 16 }}>
        <SectionHead title="Audit trail" meta={a.auditCaption} actions={<Chip>{active.length ? `${rows.length} shown` : a.auditBadge}</Chip>} />
      </div>
      <Card pad={false} className="ad-audit">
        <div className="ad-tools">
          <SearchField value={a.query ?? ""} onChange={(s) => a.setQuery?.({ target: { value: s } })} placeholder="Search every event, person, record or system" />
          {list(a.auditFilters).map(filterMenu)}
          {active.length > 0 && (
            <Btn variant="ghost" size="sm" onClick={() => setFlt({})}>
              Clear filters
            </Btn>
          )}
        </div>
        <div ref={tableRef} className="ui-table" style={{ "--cols": "88px minmax(0,1.6fr) minmax(0,1.1fr) minmax(0,1fr) 92px 150px" } as CSSProperties}>
          <div className="ui-tr is-head">
            {cols.map((c, i) => (
              <span key={c} className={i >= 2 && i <= 4 ? "ad-hide-sm" : i === 0 ? "ad-hide-xs" : undefined}>
                {c}
              </span>
            ))}
          </div>
          {rows.map((r, i) => (
            <div
              key={rowKeys[i]}
              data-k={rowKeys[i]}
              className="ui-tr is-click"
              style={{ "--i": i } as CSSProperties}
              role="button"
              tabIndex={0}
              onClick={r.open}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  r.open?.();
                }
              }}
            >
              <span className="ui-td ad-time ad-hide-xs">{r.when}</span>
              <span className="ui-td ad-strong">{r.title}</span>
              <span className="ui-td ad-hide-sm">
                <span className="ui-who">
                  <ActorFace name={String(r.actor || "Pulse")} size={24} />
                  <span>
                    <b>{r.actor}</b>
                  </span>
                </span>
              </span>
              <span className="ui-td ad-hide-sm">{r.rel}</span>
              <span className="ui-td ad-hide-sm">{r.src}</span>
              <span className="ui-td">
                <Chip tone={statusTone(r.status)} dot>
                  {r.status}
                </Chip>
              </span>
            </div>
          ))}
        </div>
        {rows.length === 0 && (
          <Empty
            title="No events match"
            sub={active.length ? "Nothing in the latest events fits these filters." : "Nothing matches that search yet."}
            action={
              active.length ? (
                <Btn size="sm" onClick={() => setFlt({})}>
                  Clear filters
                </Btn>
              ) : undefined
            }
          />
        )}
        <div className="ad-foot">
          <span>{a.auditFooter}</span>
          <span>Newest first</span>
        </div>
      </Card>
    </div>
  );
}
