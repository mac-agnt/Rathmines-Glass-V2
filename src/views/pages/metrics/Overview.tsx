import { Fragment, useId, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Chip } from "../../../components/ui";
import { Delta, smooth, useWidth } from "./charts";
import * as M from "./model";

export type DashLink = { id: string; label: string; color: string; custom?: boolean; pick: () => void };

type Health = "ok" | "watch" | "look";
type Row = { d: DashLink; a: M.Aspect; hero: M.MetricSeed; rest: M.MetricSeed[]; health: Health };

const WORDS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const word = (n: number) => WORDS[n] || String(n);
const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
/** A metric that moved the wrong way. */
const slips = (m: M.MetricSeed) => m[3] === "down";
const HEALTH: Record<Health, { tone: "ok" | "warn" | "bad"; label: string }> = {
  ok: { tone: "ok", label: "On track" },
  watch: { tone: "warn", label: "One to watch" },
  look: { tone: "bad", label: "Needs a look" },
};

/* One dashboard, read for the overview: the metric its monthly line measures is the hero,
   the rest follow with anything slipping first. Two or more slipping means it needs a look. */
function read(d: DashLink): Row | null {
  const a = M.aspectOf(d.id);
  if (!a || !a.metrics.length) return null;
  const eur = /^EUR/.test(a.chartUnit);
  const last = a.chart.length ? a.chart[a.chart.length - 1][1] : 0;
  const at = Math.max(0, a.metrics.findIndex((m) => Math.abs(M.parseNum(m[1]) / (eur ? 1000 : 1) - last) <= Math.max(1, last * 0.03)));
  const rest = a.metrics.filter((_, j) => j !== at).sort((x, y) => Number(slips(y)) - Number(slips(x)));
  const n = a.metrics.filter(slips).length;
  return { d, a, hero: a.metrics[at], rest, health: n >= 2 ? "look" : n === 1 ? "watch" : "ok" };
}

/* The area's twelve months as one line. Hover reads a month; the dashed line is its target. */
function Trend({ a, color, height }: { a: M.Aspect; color: string; height: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hov, setHov] = useState<number | null>(null);
  const id = "ov" + useId().replace(/:/g, "");
  const vals = a.chart.map((c) => c[1]);
  const fmt = M.fmtFor(a.chartUnit);
  const n = vals.length;
  const lo = Math.min(...vals, a.target ?? Infinity);
  const hi = Math.max(...vals, a.target ?? -Infinity);
  const pad = 6;
  const X = (i: number) => pad + (i * (w - pad * 2)) / Math.max(1, n - 1);
  const Y = (v: number) => pad + (height - pad * 2) * (1 - (v - lo) / (hi - lo || 1));
  const line = smooth(vals.map((v, i) => [X(i), Y(v)] as [number, number]));
  const at = hov ?? n - 1;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHov(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - pad) / Math.max(1, w - pad * 2)) * (n - 1)))));
  };
  return (
    <div ref={ref} className="ov-trend" style={{ height }} onPointerMove={move} onPointerLeave={() => setHov(null)}>
      {w > 0 && n > 1 && (
        <svg width={w} height={height} role="img" aria-label={`${a.chartTitle}: ${fmt(vals[0])} in ${a.chart[0][0]} to ${fmt(vals[n - 1])} in ${a.chart[n - 1][0]}`}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".22" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {a.target !== undefined && (
            <>
              <line x1={pad} x2={w - pad} y1={Y(a.target)} y2={Y(a.target)} className="ov-target" />
              <text x={w - pad} y={Y(a.target) - 5} textAnchor="end" className="ov-target-label">
                target {fmt(a.target)}
              </text>
            </>
          )}
          <path d={`${line} L${X(n - 1).toFixed(1)},${height} L${X(0).toFixed(1)},${height} Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {hov !== null && <line x1={X(at)} x2={X(at)} y1={0} y2={height} className="ov-cross" />}
          <circle cx={X(at)} cy={Y(vals[at])} r="4" fill={color} className="ov-dot" />
        </svg>
      )}
      {hov !== null && w > 0 && (
        <span className="ov-tip" style={{ left: Math.max(44, Math.min(w - 44, X(at))) }}>
          {a.chart[at][0]} <b>{fmt(vals[at])}</b>
        </span>
      )}
    </div>
  );
}

function Tile({ r, big, i }: { r: Row; big?: boolean; i: number }) {
  const { d, a, hero, rest, health } = r;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    d.pick();
  };
  return (
    <div
      className={big ? "ui-card ov-tile is-big" : "ui-card ov-tile"}
      role="link"
      tabIndex={0}
      aria-label={`Open ${d.label}: ${HEALTH[health].label}`}
      onClick={d.pick}
      onKeyDown={onKey}
      style={{ "--i": i, "--tc": d.color } as CSSProperties}
    >
      <div className="ov-top">
        <i className="ov-sq" aria-hidden="true" />
        <div className="ov-id">
          <b>{d.label}</b>
          <small>{d.custom ? "Built from your data" : titleCase(a.owner)}</small>
        </div>
        <Chip tone={HEALTH[health].tone}>{HEALTH[health].label}</Chip>
      </div>
      <div className="ov-hero">
        <span>
          {hero[0]} · {hero[4]}
        </span>
        <div>
          <b>{hero[1]}</b>
          <Delta text={hero[2]} up={!/^[−-]/.test(hero[2])} good={!slips(hero)} />
        </div>
      </div>
      <Trend a={a} color={d.color} height={big ? 92 : 60} />
      <ul className="ov-rest">
        {(big ? rest : rest.slice(0, 2)).map((m) => (
          <li key={m[0]}>
            <span>{m[0]}</span>
            <b>{m[1]}</b>
            <Delta text={m[2]} up={!/^[−-]/.test(m[2])} good={!slips(m)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Finance", "Finance and Operations", "Finance, Operations and Sales": each name opens its dashboard. */
function Names({ rows }: { rows: Row[] }) {
  return (
    <>
      {rows.map((r, i) => (
        <Fragment key={r.d.id}>
          {i > 0 && (i === rows.length - 1 ? " and " : ", ")}
          <button type="button" className="ov-jump" onClick={r.d.pick}>
            {r.d.label}
          </button>
        </Fragment>
      ))}
    </>
  );
}

/* Dashboards › Overview: the whole business on one page. One sentence says where to look,
   the dashboards that need it come first and larger, the rest sit below, each with its main
   number, its year and what else moved. A tile opens its dashboard; added ones join on their own. */
export default function Overview({ dashboards, onAdd }: { dashboards: DashLink[]; onAdd?: () => void }) {
  const rows = dashboards.map(read).filter((r): r is Row => !!r);
  const look = rows.filter((r) => r.health === "look");
  const watch = rows.filter((r) => r.health === "watch");
  const ok = rows.filter((r) => r.health === "ok");
  const total = word(rows.length).toLowerCase();

  let lede: ReactNode;
  if (ok.length === rows.length) lede = <>All {total} dashboards are on track.</>;
  else
    lede = (
      <>
        <b>{word(ok.length)}</b> of {total} dashboards {ok.length === 1 ? "is" : "are"} on track.{" "}
        {look.length > 0 && (
          <>
            <Names rows={look} /> {look.length === 1 ? "needs" : "need"} a look
            {watch.length > 0 ? ", and " : "."}
          </>
        )}
        {watch.length > 0 && (
          <>
            <Names rows={watch} /> {watch.length === 1 ? "has" : "each have"} one number slipping.
          </>
        )}
      </>
    );

  return (
    <section className="ov" aria-label="Every dashboard at a glance">
      <p className="ov-lede">{lede}</p>
      {look.length > 0 && (
        <div className="ov-grid is-big">
          {look.map((r, i) => (
            <Tile key={r.d.id} r={r} big i={i} />
          ))}
        </div>
      )}
      <div className="ov-grid">
        {watch.concat(ok).map((r, i) => (
          <Tile key={r.d.id} r={r} i={look.length + i} />
        ))}
      </div>
      {onAdd && (
        <button type="button" className="ov-add" onClick={onAdd}>
          <span className="db-add-plus" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M12 5v14 M5 12h14" />
            </svg>
          </span>
          <b>Add dashboard</b>
          <span>Name a depot, a customer group or a project and Pulse builds it.</span>
        </button>
      )}
    </section>
  );
}
