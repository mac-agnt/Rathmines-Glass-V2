import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { smooth, useWidth } from "./charts";
import LiveMap, { type LatLng } from "../../../components/LiveMap";

/* Signature visuals for the Metrics areas. Each one is interactive in a way that
   answers a question: which month, which account, which channel, which crew. */

const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ── tick gauge: a 240° arc of ticks that light up to the value ────────── */

export function TickGauge({ value, color, ticks = 44, children }: { value: number; color: string; ticks?: number; children?: ReactNode }) {
  const on = Math.round(Math.max(0, Math.min(1, value)) * ticks);
  const cx = 100;
  const cy = 100;
  return (
    <div className="ma-gauge">
      <svg viewBox="0 0 200 150" width="100%" aria-hidden="true">
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const a = ((150 + (240 * i) / ticks) * Math.PI) / 180;
          const r1 = i % 4 === 0 ? 68 : 73;
          const lit = i <= on;
          return (
            <line
              key={i}
              x1={cx + r1 * Math.cos(a)}
              y1={cy + r1 * Math.sin(a)}
              x2={cx + 88 * Math.cos(a)}
              y2={cy + 88 * Math.sin(a)}
              className={lit ? "ma-tick is-on" : "ma-tick"}
              style={lit ? { stroke: color, animationDelay: i * 18 + "ms" } : undefined}
            />
          );
        })}
      </svg>
      <div className="ma-gauge-center">{children}</div>
    </div>
  );
}

/* ── month bars: pick a month, everything else on the page follows ──────── */

export function MonthBars({ labels, values, goal, goalLabel, fmt, selected, onSelect, color }: {
  labels: string[];
  values: number[];
  goal: number;
  goalLabel: string;
  fmt: (n: number) => string;
  selected: number;
  onSelect: (i: number) => void;
  color: string;
}) {
  const [hov, setHov] = useState<number | null>(null);
  const top = Math.max(goal, ...values) * 1.12 || 1;
  return (
    <div className="ma-mbars" onPointerLeave={() => setHov(null)}>
      <div className="ma-mbars-goal" style={{ bottom: `calc(24px + (100% - 24px) * ${(goal / top).toFixed(4)})` }}>
        <span>{goalLabel}</span>
      </div>
      {values.map((v, i) => {
        const on = selected === i;
        return (
          <button
            key={labels[i] + i}
            type="button"
            className={on ? "ma-mbar is-on" : hov === i ? "ma-mbar is-hov" : "ma-mbar"}
            onPointerEnter={() => setHov(i)}
            onClick={() => onSelect(i)}
            aria-pressed={on}
            aria-label={`${labels[i]}: ${fmt(v)}`}
          >
            {(hov === i || (hov === null && on)) && (
              <span className="ma-mbar-tip" style={{ bottom: `calc(${((100 * v) / top).toFixed(2)}% + 8px)` }}>
                {fmt(v)}
              </span>
            )}
            <span className="ma-mbar-track">
              <i style={{ height: `${(100 * v) / top}%`, background: on ? color : v >= goal ? `color-mix(in oklab, ${color} 34%, var(--track))` : undefined, animationDelay: i * 35 + "ms" }} />
            </span>
            <span className="ma-mbar-label">{labels[i]}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── leaderboard: rows re-sort with a FLIP glide when the data changes ──── */

export type Rank = { key: string; name: string; sub: string; value: number; delta: number; color: string };

export function Leaderboard({ rows, fmt, pinned }: { rows: Rank[]; fmt: (n: number) => string; pinned?: Rank }) {
  const sorted = useMemo(() => rows.slice().sort((x, y) => y.value - x.value), [rows]);
  const max = Math.max(...sorted.map((r) => r.value)) || 1;
  const els = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    els.current.forEach((el, key) => {
      const top = el.offsetTop;
      const before = tops.current.get(key);
      if (before !== undefined && before !== top && !still()) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.9,.2,1)" });
      }
      tops.current.set(key, top);
    });
  });
  return (
    <ol className="ma-lead">
      {sorted.map((r, i) => (
        <li
          key={r.key}
          ref={(el) => {
            if (el) els.current.set(r.key, el);
            else els.current.delete(r.key);
          }}
        >
          <span className="ma-lead-rank">{i + 1}</span>
          <span className="ma-lead-av" style={{ background: r.color }}>
            {r.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0])
              .join("")}
          </span>
          <span className="ma-lead-who">
            <b>{r.name}</b>
            <small>{r.sub}</small>
            <span className="ma-lead-bar">
              <i style={{ transform: `scaleX(${(r.value / max).toFixed(4)})`, background: i === 0 ? "var(--c)" : undefined }} />
            </span>
          </span>
          <span className="ma-lead-val">{fmt(r.value)}</span>
          <span className={r.delta >= 0 ? "ma-lead-delta is-up" : "ma-lead-delta is-down"}>
            {(r.delta >= 0 ? "+" : "−") + Math.abs(r.delta).toFixed(1)}%
          </span>
        </li>
      ))}
      {pinned && (
        <li className="is-pinned">
          <span className="ma-lead-rank">·</span>
          <span className="ma-lead-av" style={{ background: pinned.color }} />
          <span className="ma-lead-who">
            <b>{pinned.name}</b>
            <small>{pinned.sub}</small>
          </span>
          <span className="ma-lead-val">{fmt(pinned.value)}</span>
          <span className={pinned.delta >= 0 ? "ma-lead-delta is-up" : "ma-lead-delta is-down"}>
            {(pinned.delta >= 0 ? "+" : "−") + Math.abs(pinned.delta).toFixed(1)}%
          </span>
        </li>
      )}
    </ol>
  );
}

/* ── uptime ticks: one bar per day, hover for the day ──────────────────── */

export type Day = { s: "ok" | "warn" | "bad"; label: string; note: string };

export function UptimeBars({ days }: { days: Day[] }) {
  const [hov, setHov] = useState<number | null>(null);
  return (
    <div className="ma-up" onPointerLeave={() => setHov(null)}>
      {days.map((d, i) => (
        <i key={i} className={"is-" + d.s} data-hov={hov === i ? "1" : undefined} onPointerEnter={() => setHov(i)} style={{ animationDelay: i * 5 + "ms" }} />
      ))}
      {hov !== null && (
        <span className="ma-up-tip" style={{ left: `${(100 * (hov + 0.5)) / days.length}%` }}>
          <b>{days[hov].label}</b>
          {days[hov].note}
        </span>
      )}
    </div>
  );
}

/* ── alluvial: each channel's flow through the funnel ───────────────────── */

export type Flow = { key: string; label: string; color: string; counts: number[] };

export function Alluvial({ stages, flows, active, onActive }: { stages: string[]; flows: Flow[]; active: string | null; onActive: (k: string | null) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const H = 250;
  const padT = 34;
  const padB = 10;
  const padL = 104;
  const padR = 44;
  const nodeW = 10;
  const gap = 4;
  const S = stages.length;
  const totals = stages.map((_, s) => flows.reduce((t, f) => t + f.counts[s], 0));
  const k = (H - padT - padB - gap * (flows.length - 1)) / (Math.max(...totals) || 1);
  const xs = stages.map((_, s) => padL + (s * (w - padL - padR - nodeW)) / Math.max(1, S - 1));
  const segs = stages.map((_, s) => {
    const span = totals[s] * k + gap * (flows.length - 1);
    let y = padT + (H - padT - padB - span) / 2;
    return flows.map((f) => {
      const h = Math.max(f.counts[s] > 0 ? 1.5 : 0, f.counts[s] * k);
      const seg = { y0: y, y1: y + h };
      y += h + gap;
      return seg;
    });
  });
  const ribbon = (s: number, fi: number) => {
    const a = segs[s][fi];
    const b = segs[s + 1][fi];
    const x0 = xs[s] + nodeW;
    const x1 = xs[s + 1];
    const m = (x0 + x1) / 2;
    return `M${x0},${a.y0} C${m},${a.y0} ${m},${b.y0} ${x1},${b.y0} L${x1},${b.y1} C${m},${b.y1} ${m},${a.y1} ${x0},${a.y1} Z`;
  };
  return (
    <div ref={ref} className="ma-alluvial" onPointerLeave={() => onActive(null)}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label="Channels through the funnel">
          {stages.map((st, s) => (
            <g key={st}>
              <text x={xs[s] + nodeW / 2} y={14} textAnchor="middle" className="ma-al-stage">
                {st}
              </text>
              <text x={xs[s] + nodeW / 2} y={27} textAnchor="middle" className="ma-al-total">
                {totals[s]}
              </text>
            </g>
          ))}
          {flows.map((f, fi) => (
            <g
              key={f.key}
              className={active === null ? "ma-al-flow" : active === f.key ? "ma-al-flow is-on" : "ma-al-flow is-off"}
              onPointerEnter={() => onActive(f.key)}
              style={{ "--fc": f.color, animationDelay: fi * 90 + "ms" } as CSSProperties}
            >
              {stages.slice(0, -1).map((_, s) => (
                <path key={s} d={ribbon(s, fi)} className="ma-al-ribbon" />
              ))}
              {stages.map((_, s) => (
                <rect key={s} x={xs[s]} y={segs[s][fi].y0} width={nodeW} height={Math.max(1.5, segs[s][fi].y1 - segs[s][fi].y0)} rx="2.5" className="ma-al-node" />
              ))}
              <text x={padL - 12} y={(segs[0][fi].y0 + segs[0][fi].y1) / 2 + 4} textAnchor="end" className="ma-al-label">
                {f.label}
              </text>
              {active === f.key &&
                stages.map((_, s) => (
                  <text key={"n" + s} x={xs[s] + nodeW + 6} y={(segs[s][fi].y0 + segs[s][fi].y1) / 2 + 4} className="ma-al-count">
                    {f.counts[s]}
                  </text>
                ))}
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

/* ── quadrant: where each channel sits on cost against conversion ─────── */

export type Point = { key: string; label: string; x: number; y: number; size: number; color: string; note: string };

export function Quadrant({ points, xFmt, yFmt, xLabel, yLabel, active, onActive }: {
  points: Point[];
  xFmt: (n: number) => string;
  yFmt: (n: number) => string;
  xLabel: string;
  yLabel: string;
  active: string | null;
  onActive: (k: string | null) => void;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const H = 236;
  const pad = { l: 34, r: 14, t: 12, b: 30 };
  const maxX = Math.max(...points.map((p) => p.x), 1) * 1.25;
  const minX = -maxX * 0.2; // room for free channels at €0 without clipping their bubbles
  const maxY = Math.max(...points.map((p) => p.y), 1) * 1.3;
  const maxS = Math.max(...points.map((p) => p.size), 1);
  const X = (v: number) => pad.l + ((w - pad.l - pad.r) * (v - minX)) / (maxX - minX);
  const Y = (v: number) => H - pad.b - ((H - pad.t - pad.b) * v) / maxY;
  const hov = points.find((p) => p.key === active);
  return (
    <div ref={ref} className="ma-quad" onPointerLeave={() => onActive(null)}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label={`${yLabel} against ${xLabel}`}>
          <line x1={X(maxX / 2)} x2={X(maxX / 2)} y1={pad.t} y2={H - pad.b} className="ma-quad-mid" />
          <line x1={pad.l} x2={w - pad.r} y1={Y(maxY / 2)} y2={Y(maxY / 2)} className="ma-quad-mid" />
          <text x={pad.l + 8} y={pad.t + 12} className="ma-quad-zone">Scale it</text>
          <text x={w - pad.r - 8} y={pad.t + 12} textAnchor="end" className="ma-quad-zone">Works, costs more</text>
          <text x={pad.l + 8} y={H - pad.b - 8} className="ma-quad-zone">Cheap, slow to convert</text>
          <text x={w - pad.r - 8} y={H - pad.b - 8} textAnchor="end" className="ma-quad-zone">Rethink</text>
          <text x={(w + pad.l) / 2} y={H - 6} textAnchor="middle" className="ma-quad-axis">{xLabel}</text>
          <text x={10} y={(H - pad.b + pad.t) / 2} textAnchor="middle" className="ma-quad-axis" transform={`rotate(-90 10 ${(H - pad.b + pad.t) / 2})`}>
            {yLabel}
          </text>
          {points
            .slice()
            .sort((p, q) => q.size - p.size)
            .map((p, i) => {
            const r = 9 + 22 * Math.sqrt(p.size / maxS);
            return (
              <g
                key={p.key}
                className={active === null ? "ma-quad-pt" : active === p.key ? "ma-quad-pt is-on" : "ma-quad-pt is-off"}
                style={{ "--fc": p.color, animationDelay: i * 80 + "ms", transformOrigin: `${X(p.x)}px ${Y(p.y)}px` } as CSSProperties}
                onPointerEnter={() => onActive(p.key)}
              >
                <circle cx={X(p.x)} cy={Y(p.y)} r={r} />
                <text x={X(p.x)} y={Y(p.y) + 3.5} textAnchor="middle">
                  {p.label.split(" ")[0]}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hov && w > 0 && (
        <div className="mx-tip ma-quad-tip" style={{ left: Math.min(w - 170, X(hov.x) + 16), top: Math.max(0, Y(hov.y) - 70) }}>
          <div className="mx-tip-head">{hov.label}</div>
          <div className="mx-tip-row">
            <span>{xLabel}</span>
            <b>{xFmt(hov.x)}</b>
          </div>
          <div className="mx-tip-row">
            <span>{yLabel}</span>
            <b>{yFmt(hov.y)}</b>
          </div>
          <div className="mx-tip-diff">{hov.note}</div>
        </div>
      )}
    </div>
  );
}

/* ── crew timeline: who is where this week ─────────────────────────────── */

export type Lane = { key: string; name: string; role: string; color: string; load: number; open?: boolean };
export type Job = { id: string; lane: string; day: number; start: number; dur: number; title: string; client: string; loc: string; locColor: string };

export function Gantt({ lanes, jobs, days, from, to, nowDay, nowHour, onAssign, compact }: {
  compact?: boolean;
  lanes: Lane[];
  jobs: Job[];
  days: { label: string; date: string }[];
  from: number;
  to: number;
  nowDay: number;
  nowHour: number;
  onAssign: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ job: Job; x: number; y: number } | null>(null);
  const span = to - from;
  const show = (job: Job, el: HTMLElement) => {
    const b = box.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (b) setTip({ job, x: r.left - b.left + r.width / 2, y: r.top - b.top });
  };
  return (
    <div ref={box} className={compact ? "ma-gantt is-compact" : "ma-gantt"} style={{ "--days": days.length } as CSSProperties} onPointerLeave={() => setTip(null)}>
      <div className="ma-g-row is-head">
        <span />
        {days.map((d, i) => (
          <span key={d.label} className={i === nowDay ? "ma-g-day is-today" : "ma-g-day"}>
            <b>{d.label}</b>
            {d.date}
            {days.length === 1 && (
              <span className="ma-g-hours" aria-hidden="true">
                {Array.from({ length: Math.floor(span / 2) + 1 }, (_, k) => from + k * 2).map((h) => (
                  <span key={h} style={{ left: `${(100 * (h - from)) / span}%` }}>
                    {String(h).padStart(2, "0")}
                  </span>
                ))}
              </span>
            )}
          </span>
        ))}
      </div>
      {lanes.map((l, li) => (
        <div key={l.key} className={l.open ? "ma-g-row is-open" : "ma-g-row"} style={{ "--i": li } as CSSProperties}>
          <span className="ma-g-who">
            <span className="ma-lead-av" style={{ background: l.color }}>
              {l.open ? "?" : l.name.split(" ").map((p) => p[0]).join("")}
            </span>
            <span>
              <b>{l.name}</b>
              <small>{l.role}</small>
            </span>
            {!l.open && (
              <span className="ma-g-load" title={`${Math.round(l.load * 100)}% booked`}>
                <i style={{ transform: `scaleX(${Math.min(1, l.load).toFixed(3)})` }} />
              </span>
            )}
          </span>
          {days.map((d, di) => (
            <span key={d.label} className={di === nowDay ? "ma-g-cell is-today" : "ma-g-cell"}>
              {di === nowDay && nowHour > from && nowHour < to && <i className="ma-g-now" style={{ left: `${(100 * (nowHour - from)) / span}%` }} />}
              {jobs
                .filter((j) => j.lane === l.key && j.day === di)
                .map((j) => (
                  <span
                    key={j.id}
                    className={l.open ? "ma-job is-open" : "ma-job"}
                    style={{ left: `${(100 * (j.start - from)) / span}%`, width: `calc(${(100 * j.dur) / span}% - 3px)`, "--lc": j.locColor } as CSSProperties}
                    onPointerEnter={(e) => show(j, e.currentTarget)}
                  >
                    <b>{j.title}</b>
                    <small>{j.client}</small>
                    {l.open && (
                      <button type="button" className="ma-job-assign" onClick={() => onAssign(j.id)}>
                        Assign
                      </button>
                    )}
                  </span>
                ))}
            </span>
          ))}
        </div>
      ))}
      {tip && (
        <div className="mx-tip ma-g-tip" style={{ left: tip.x, top: tip.y }}>
          <div className="mx-tip-head">{tip.job.title}</div>
          <div className="mx-tip-row">
            <span>{tip.job.client}</span>
          </div>
          <div className="mx-tip-row">
            <i style={{ background: tip.job.locColor }} />
            <span>{tip.job.loc}</span>
            <b>
              {String(Math.floor(tip.job.start)).padStart(2, "0")}:{tip.job.start % 1 ? "30" : "00"} · {tip.job.dur}h
            </b>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── depot map: the yards, this week's sites and the vans on the road, on a real map ─ */

export type Depot = { key: string; name: string; at: LatLng; jobs: number; color: string };
export type Site = { name: string; at: LatLng; depot: string; van?: boolean };

export function DepotMap({ depots, sites, active, onActive }: { depots: Depot[]; sites: Site[]; active: string | null; onActive: (k: string | null) => void }) {
  return (
    <div className="ma-map">
      <LiveMap
        label="Yards and this week's sites"
        height={256}
        places={depots.map((d) => ({ key: d.key, name: d.name, at: d.at, color: d.color, count: d.jobs }))}
        sites={sites.map((s) => ({ name: s.name, at: s.at, place: s.depot, van: s.van }))}
        active={active}
        onActive={onActive}
      />
    </div>
  );
}

/* ── waterfall: how the month's cash got from opening to closing ───────── */

export type Step = { label: string; value: number; total?: boolean };

export function Waterfall({ steps, fmt, color }: { steps: Step[]; fmt: (n: number) => string; color: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hov, setHov] = useState<number | null>(null);
  const H = 230;
  const pad = { l: 8, r: 8, t: 26, b: 30 };
  let run = 0;
  const bars = steps.map((s) => {
    const from = s.total ? 0 : run;
    const to = s.total ? s.value : run + s.value;
    run = s.total ? s.value : to;
    return { ...s, from, to };
  });
  const top = Math.max(...bars.map((b) => Math.max(b.from, b.to))) * 1.08 || 1;
  const n = steps.length;
  const slot = (w - pad.l - pad.r) / n;
  const bw = Math.min(46, slot * 0.56);
  const Y = (v: number) => H - pad.b - ((H - pad.t - pad.b) * v) / top;
  return (
    <div ref={ref} className="ma-wf" onPointerLeave={() => setHov(null)}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label="Cash waterfall">
          <line x1={pad.l} x2={w - pad.r} y1={Y(0)} y2={Y(0)} className="mx-grid-line" />
          {bars.map((b, i) => {
            const x = pad.l + slot * i + (slot - bw) / 2;
            const y0 = Y(Math.max(b.from, b.to));
            const y1 = Y(Math.min(b.from, b.to));
            const fill = b.total ? "var(--neutral)" : b.value >= 0 ? color : "var(--bad)";
            return (
              <g key={b.label} onPointerEnter={() => setHov(i)} className={hov !== null && hov !== i ? "ma-wf-bar is-off" : "ma-wf-bar"}>
                {i < n - 1 && <line x1={x + bw} x2={x + slot} y1={Y(b.to)} y2={Y(b.to)} className="ma-wf-link" />}
                <rect x={x} y={y0} width={bw} height={Math.max(2, y1 - y0)} rx="6" style={{ fill, transformOrigin: `${x + bw / 2}px ${b.value >= 0 || b.total ? y1 : y0}px`, animationDelay: i * 110 + "ms" }} className={b.total ? "is-total" : undefined} />
                <text x={x + bw / 2} y={y0 - 8} textAnchor="middle" className="ma-wf-val">
                  {(b.total ? "" : b.value >= 0 ? "+" : "−") + fmt(Math.abs(b.value))}
                </text>
                <text x={x + bw / 2} y={H - 10} textAnchor="middle" className="mx-axis">
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/* ── lollipops against a target ───────────────────────────────────────── */

export function Lollipop({ labels, values, target, fmt, unit }: { labels: string[]; values: number[]; target: number; fmt: (n: number) => string; unit: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hov, setHov] = useState<number | null>(null);
  const H = 214;
  const pad = { l: 34, r: 12, t: 22, b: 26 };
  const top = Math.max(target, ...values) * 1.2 || 1;
  const n = values.length;
  const X = (i: number) => pad.l + ((w - pad.l - pad.r) * (i + 0.5)) / n;
  const Y = (v: number) => H - pad.b - ((H - pad.t - pad.b) * v) / top;
  const maxI = values.indexOf(Math.max(...values));
  return (
    <div ref={ref} className="ma-lolli" onPointerLeave={() => setHov(null)}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label={`${unit} against target`}>
          <rect x={pad.l} y={Y(target)} width={w - pad.l - pad.r} height={Y(0) - Y(target)} className="ma-lolli-band" />
          <line x1={pad.l} x2={w - pad.r} y1={Y(target)} y2={Y(target)} className="ma-lolli-target" />
          <text x={pad.l - 6} y={Y(target) + 3.5} textAnchor="end" className="mx-axis">
            {target}
          </text>
          {values.map((v, i) => {
            const over = v > target;
            return (
              <g key={labels[i] + i} onPointerEnter={() => setHov(i)} className={hov === i ? "ma-lolli-g is-on" : "ma-lolli-g"}>
                <rect x={X(i) - 12} y={pad.t} width="24" height={H - pad.t - pad.b} className="ma-lolli-hit" />
                <line x1={X(i)} x2={X(i)} y1={Y(0)} y2={Y(v)} className={over ? "ma-lolli-stem is-over" : "ma-lolli-stem"} style={{ animationDelay: i * 45 + "ms" }} />
                <circle cx={X(i)} cy={Y(v)} r={hov === i ? 7 : 5.5} className={over ? "ma-lolli-dot is-over" : "ma-lolli-dot"} style={{ animationDelay: 200 + i * 45 + "ms" }} />
                <text x={X(i)} y={H - 8} textAnchor="middle" className={hov === i ? "mx-axis is-on" : "mx-axis"}>
                  {labels[i]}
                </text>
                {(hov === i || (hov === null && i === maxI)) && (
                  <g>
                    <rect x={X(i) - 26} y={Y(v) - 30} width="52" height="20" rx="6" className="ma-lolli-chip" />
                    <text x={X(i)} y={Y(v) - 16} textAnchor="middle" className="ma-lolli-chip-t">
                      {hov === null ? "Max " : ""}
                      {fmt(v)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/* ── tiny sparkline path for inline use (no axes) ─────────────────────── */

export function MiniLine({ values, color, w = 120, h = 30 }: { values: number[]; color: string; w?: number; h?: number }) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts = values.map((v, i) => [(i * w) / (values.length - 1), 2 + (h - 4) * (1 - (v - lo) / (hi - lo || 1))] as [number, number]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="ma-mini" aria-hidden="true">
      <path d={smooth(pts)} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
