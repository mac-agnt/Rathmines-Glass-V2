import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { DAYS, dayLabel, level, type Grid } from "./model";

/* ── helpers ───────────────────────────────────────────────────────────── */

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Catmull-Rom through the points, as cubic Béziers. */
export function smooth(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const k = 1 / 6;
    d += ` C${(p1[0] + (p2[0] - p0[0]) * k).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) * k).toFixed(1)}`;
    d += ` ${(p2[0] - (p3[0] - p1[0]) * k).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) * k).toFixed(1)}`;
    d += ` ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function niceStep(x: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(x, 1e-9))));
  const f = x / pow;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pow;
}
function ticks(lo: number, hi: number, n = 3) {
  const step = niceStep((hi - lo) / n || 1);
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) out.push(v);
  return out;
}

export const Arrow = ({ up }: { up: boolean }) => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={up ? "M7 17 17 7 M8 7h9v9" : "M7 7l10 10 M17 8v9H8"} />
  </svg>
);

/** The small "↗ 6.2%" chip. good decides the colour, up decides the arrow. */
export const Delta = ({ text, up, good = up }: { text: string; up: boolean; good?: boolean }) => (
  <span className={good ? "mx-delta is-good" : "mx-delta is-bad"}>
    <Arrow up={up} />
    {text.replace(/^[+−-]/, "")}
  </span>
);

export { Seg, type SegItem } from "../../../components/ui";

/* ── sparkline ─────────────────────────────────────────────────────────── */

export function Spark({ values, color, w = 92, h = 34 }: { values: number[]; color: string; w?: number; h?: number }) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts = values.map((v, i) => [2 + (i * (w - 4)) / (values.length - 1), 3 + (h - 6) * (1 - (v - lo) / (hi - lo || 1))] as [number, number]);
  const line = smooth(pts);
  const id = useRef("sp" + Math.random().toString(36).slice(2, 8)).current;
  return (
    <svg className="mx-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w - 2},${h} L2,${h} Z`} fill={`url(#${id})`} className="mx-fade" />
      <path d={line} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" vectorEffect="non-scaling-stroke" pathLength={1} className="mx-draw" />
    </svg>
  );
}

/* ── trend: this period against the last, with a hover crosshair ──────── */

export function TrendChart({ labels, tips, cur, prev, color, fmt, curLabel, prevLabel, target, targetLabel, height = 214, moreGood = true }: {
  labels: string[];
  /** Tooltip headings when the axis labels are sparse. */
  tips?: string[];
  cur: number[];
  prev: number[];
  color: string;
  fmt: (n: number) => string;
  curLabel: string;
  prevLabel: string;
  target?: number;
  targetLabel?: string;
  height?: number;
  /** False when a rise is bad news (callbacks, overdue debt). */
  moreGood?: boolean;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hov, setHov] = useState<number | null>(null);
  const padL = 44;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const all = cur.concat(prev).concat(target !== undefined ? [target] : []);
  const tk = ticks(Math.min(...all) * 0.94, Math.max(...all) * 1.03);
  const lo = tk[0];
  const hi = tk[tk.length - 1];
  const iw = Math.max(10, w - padL - padR);
  const ih = height - padT - padB;
  const x = (i: number) => padL + (cur.length < 2 ? iw / 2 : (i * iw) / (cur.length - 1));
  const y = (v: number) => padT + ih * (1 - (v - lo) / (hi - lo || 1));
  const pc = cur.map((v, i) => [x(i), y(v)] as [number, number]);
  const pp = prev.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smooth(pc);
  const gid = useRef("tg" + Math.random().toString(36).slice(2, 8)).current;
  const key = labels.join(",") + cur.join(",");

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - padL) / iw) * (cur.length - 1));
    setHov(Math.max(0, Math.min(cur.length - 1, i)));
  };
  const diff = hov !== null && prev[hov] ? ((cur[hov] - prev[hov]) / prev[hov]) * 100 : 0;
  const tipLeft = hov !== null ? (x(hov) > w * 0.62 ? x(hov) - 172 : x(hov) + 14) : 0;
  const tipTop = hov !== null ? Math.max(0, Math.min(height - 104, Math.min(pc[hov][1], pp[hov][1]) - 46)) : 0;

  return (
    <div ref={ref} className="mx-trend" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} onPointerMove={move} onPointerLeave={() => setHov(null)} role="img" aria-label={`${curLabel} by month`}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".26" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {tk.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} className="mx-grid-line" />
              <text x={padL - 10} y={y(t) + 3.5} textAnchor="end" className="mx-axis">
                {fmt(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            l ? (
              <text key={l + i} x={x(i)} y={height - 7} textAnchor="middle" className={hov === i ? "mx-axis is-on" : "mx-axis"}>
                {l}
              </text>
            ) : null,
          )}
          {target !== undefined && (
            <g>
              <line x1={padL} x2={w - padR} y1={y(target)} y2={y(target)} stroke={color} strokeWidth="1.3" strokeDasharray="4 5" opacity=".8" />
              {targetLabel && (
                <text x={w - padR} y={y(target) - 7} textAnchor="end" className="mx-axis" style={{ fill: color }}>
                  {targetLabel}
                </text>
              )}
            </g>
          )}
          <g key={key}>
            <path d={`${line} L${x(cur.length - 1)},${padT + ih} L${x(0)},${padT + ih} Z`} fill={`url(#${gid})`} className="mx-fade" />
            <path d={smooth(pp)} fill="none" className="mx-prev" />
            <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="mx-draw mx-draw-slow" />
          </g>
          {hov !== null && (
            <g className="mx-cross">
              <line x1={x(hov)} x2={x(hov)} y1={padT} y2={padT + ih} />
              <circle cx={pp[hov][0]} cy={pp[hov][1]} r="4" className="mx-dot-prev" />
              <circle cx={pc[hov][0]} cy={pc[hov][1]} r="5" fill="var(--panel,var(--bg))" stroke={color} strokeWidth="2.4" />
            </g>
          )}
        </svg>
      )}
      {hov !== null && (
        <div className="mx-tip" style={{ left: tipLeft, top: tipTop }}>
          <div className="mx-tip-head">{tips ? tips[hov] : labels[hov]}</div>
          <div className="mx-tip-row">
            <i style={{ background: color }} />
            <span>{curLabel}</span>
            <b>{fmt(cur[hov])}</b>
          </div>
          <div className="mx-tip-row is-prev">
            <i />
            <span>{prevLabel}</span>
            <b>{fmt(prev[hov])}</b>
          </div>
          <div className={diff >= 0 === moreGood ? "mx-tip-diff is-good" : "mx-tip-diff is-bad"}>
            {(diff >= 0 ? "+" : "−") + Math.abs(diff).toFixed(1)}% on {prevLabel.toLowerCase()}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── bars with a target line ──────────────────────────────────────────── */

export function TargetBars({ values, labels, target, color, fmt, unit, peak }: {
  values: number[];
  labels: string[];
  target: number;
  color: string;
  fmt: (n: number) => string;
  unit: string;
  peak: number;
}) {
  const [hov, setHov] = useState<number | null>(null);
  const top = Math.max(target, ...values) * 1.12 || 1;
  return (
    <div className="mx-tbars" onPointerLeave={() => setHov(null)}>
      <div className="mx-tbars-target" style={{ bottom: `calc(20px + (100% - 20px) * ${(target / top).toFixed(4)})` }}>
        <span>Target · {fmt(target)}</span>
      </div>
      {values.map((v, i) => {
        const on = i === peak;
        return (
          <div key={labels[i]} className="mx-tbar" onPointerEnter={() => setHov(i)}>
            {hov === i && (
              <span className="mx-tbar-tip">
                {fmt(v)} {unit}
              </span>
            )}
            <div className="mx-tbar-track">
              <div
                className={on ? "mx-tbar-fill is-on" : hov === i ? "mx-tbar-fill is-hov" : "mx-tbar-fill"}
                style={{ height: `${Math.max(3, (100 * v) / top)}%`, background: on ? color : undefined, animationDelay: i * 40 + "ms" } as CSSProperties}
              />
            </div>
            <span className={on ? "mx-tbar-label is-on" : "mx-tbar-label"} style={on ? { color } : undefined}>
              {labels[i]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ── concentric rings: a split read like a gauge ─────────────────────── */

export function RingSplit({ rows, center, centerSub }: { rows: { key: string; value: string; share: number; color: string }[]; center: string; centerSub: string }) {
  const R = [70, 56, 42, 28];
  const SWEEP = 270;
  const arc = (r: number, frac: number) => {
    const a0 = (135 * Math.PI) / 180;
    const a1 = a0 + (SWEEP * Math.max(0.002, frac) * Math.PI) / 180;
    const p = (a: number) => [80 + r * Math.cos(a), 80 + r * Math.sin(a)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${SWEEP * frac > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  };
  const shown = rows.slice(0, 4);
  return (
    <div className="mx-rings">
      <svg width="160" height="160" viewBox="0 0 160 160" aria-hidden="true">
        {shown.map((row, i) => (
          <g key={row.key}>
            <path d={arc(R[i], 1)} className="mx-ring-track" />
            <path d={arc(R[i], row.share)} stroke={row.color} className="mx-ring" pathLength={1} style={{ animationDelay: i * 90 + "ms" }} />
          </g>
        ))}
        <text x="80" y="82" textAnchor="middle" className="mx-ring-total">
          {center}
        </text>
        <text x="80" y="98" textAnchor="middle" className="mx-ring-sub">
          {centerSub}
        </text>
      </svg>
      <ul className="mx-rings-legend">
        {shown.map((row) => (
          <li key={row.key}>
            <span className="mx-rings-key">
              <i style={{ background: row.color }} />
              {row.key}
            </span>
            <span className="mx-rings-pct">{Math.round(row.share * 100)}%</span>
            <span className="mx-rings-val">{row.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── funnel as flowing bands ──────────────────────────────────────────── */

export function FlowBands({ stages, color }: { stages: [string, string, string, number][]; color: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const h = 188;
  const mid = 92;
  const n0 = stages[0]?.[3] || 1;
  const pad = 34;
  const xs = stages.map((_, i) => pad + (i * (w - pad * 2)) / Math.max(1, stages.length - 1));
  // Square-root thickness: a steep funnel still reads as one flow, not a horn.
  const thick = (i: number, k: number) => (14 + 82 * Math.sqrt(stages[i][3] / n0)) * k;
  const band = (k: number) => {
    const top = xs.map((x, i) => [x, mid - thick(i, k) / 2] as [number, number]);
    const bot = xs.map((x, i) => [x, mid + thick(i, k) / 2] as [number, number]).reverse();
    const ext = (p: [number, number][], dx: number) => [[p[0][0] - dx, p[0][1]] as [number, number]].concat(p, [[p[p.length - 1][0] + dx, p[p.length - 1][1]]]);
    const t = ext(top, pad);
    const b = ext(bot.reverse(), pad).reverse();
    return smooth(t) + " L" + smooth(b).slice(1) + " Z";
  };
  return (
    <div ref={ref} className="mx-flow" style={{ height: h + 30 }}>
      {w > 0 && (
        <svg width={w} height={h} aria-hidden="true">
          {xs.map((x, i) => (
            <line key={i} x1={x} x2={x} y1={18} y2={h - 6} className="mx-flow-guide" />
          ))}
          <path d={band(1.32)} fill={color} opacity=".12" className="mx-fade" />
          <path d={band(1.0)} fill={color} opacity=".26" className="mx-fade" />
          <path d={band(0.62)} fill={color} opacity=".85" className="mx-fade" />
        </svg>
      )}
      {w > 0 &&
        stages.map((s, i) => (
          <div key={s[0]} className="mx-flow-stage" style={{ left: xs[i] }}>
            {i > 0 && <span className="mx-flow-rate">{Math.round((100 * s[3]) / stages[i - 1][3])}%</span>}
            <span className="mx-flow-pill" style={{ top: mid - 11 }}>
              {s[1]}
            </span>
            <span className="mx-flow-label">{s[0]}</span>
          </div>
        ))}
    </div>
  );
}

/* ── stacked columns and ranked rows (kept for those data shapes) ─────── */

export function StackedCols({ cols, legend, color }: { cols: [string, number[]][]; legend: string[]; color: string }) {
  const [hov, setHov] = useState<number | null>(null);
  const shades = [color, "color-mix(in oklab, " + color + " 50%, var(--track))", "var(--track)"];
  const max = Math.max(...cols.map((c) => c[1].reduce((t, x) => t + x, 0))) || 1;
  const shown = cols.slice(-8);
  return (
    <div className="mx-stack-wrap">
      <div className="mx-stack" onPointerLeave={() => setHov(null)}>
        {shown.map((c, i) => {
          const total = c[1].reduce((t, x) => t + x, 0);
          return (
            <div key={c[0]} className="mx-stack-col" onPointerEnter={() => setHov(i)}>
              {hov === i && <span className="mx-tbar-tip">{total} jobs</span>}
              <div className="mx-stack-bar" style={{ height: `${(100 * total) / max}%`, animationDelay: i * 40 + "ms" }}>
                {c[1].map((v, k) => (
                  <i key={k} style={{ flex: v, background: shades[k] || "var(--track)" }} title={`${legend[k]}: ${v}`} />
                ))}
              </div>
              <span className="mx-tbar-label">{c[0]}</span>
            </div>
          );
        })}
      </div>
      <div className="mx-legend">
        {legend.map((l, k) => (
          <span key={l}>
            <i style={{ background: shades[k] || "var(--track)" }} />
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

export function RankRows({ rows, color }: { rows: [string, string, number][]; color: string }) {
  const max = Math.max(...rows.map((r) => r[2])) || 1;
  return (
    <ul className="mx-rank">
      {rows.map((r, i) => (
        <li key={r[0]}>
          <span className="mx-rank-label">{r[0]}</span>
          <span className="mx-rank-track">
            <i style={{ width: `${(100 * r[2]) / max}%`, background: i === 0 ? color : undefined, animationDelay: i * 50 + "ms" }} />
          </span>
          <span className="mx-rank-val">{r[1]}</span>
        </li>
      ))}
    </ul>
  );
}

/* ── contribution graph ──────────────────────────────────────────────── */

export function ContribGrid({ grid, unit }: { grid: Grid; unit: string }) {
  const [hov, setHov] = useState<{ w: number; d: number } | null>(null);
  const cols = grid.weeks.length;
  const cell = hov ? grid.weeks[hov.w][hov.d] : null;
  return (
    <div className="mx-cg" style={{ "--cols": cols } as CSSProperties} onPointerLeave={() => setHov(null)}>
      <div className="mx-cg-months">
        {grid.months.filter((m, i, all) => !all[i + 1] || all[i + 1].col - m.col >= 3).map((m) => (
          <span key={m.col + m.label} style={{ gridColumn: `${m.col + 1} / span 3` }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="mx-cg-grid" role="img" aria-label={`${grid.total} ${unit} over ${cols} weeks`}>
        {grid.weeks.map((col, w) =>
          col.map((c, d) => (
            <i
              key={w + ":" + d}
              className="mx-cg-dot"
              data-l={level(c.v, grid.max)}
              data-hov={hov && hov.w === w && hov.d === d ? "1" : undefined}
              style={{ gridColumn: w + 1, gridRow: d + 1, animationDelay: (w * 7 + d) * 2 + "ms" }}
              onPointerEnter={() => setHov({ w, d })}
            />
          )),
        )}
        {cell && hov && (
          <span className="mx-cg-tip" style={{ gridColumn: `${Math.min(hov.w + 1, cols - 5)} / span 6`, gridRow: hov.d < 3 ? hov.d + 2 : hov.d - 1 }}>
            <b>{cell.v === null ? "Not yet" : `${cell.v} ${unit}`}</b>
            {dayLabel(cell.date)}
          </span>
        )}
      </div>
      <div className="mx-cg-foot">
        <span>{DAYS[0]} to {DAYS[6]}, top to bottom</span>
        <span className="mx-cg-scale">
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className="mx-cg-dot" data-l={l} />
          ))}
          More
        </span>
      </div>
    </div>
  );
}
