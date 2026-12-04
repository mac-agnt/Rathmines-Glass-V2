import { useMemo, useState, type CSSProperties } from "react";
import { Card, Chip } from "../../../../components/ui";
import { Delta, TrendChart } from "../charts";
import * as M from "../model";
import { Alluvial, Quadrant, type Flow, type Point } from "../viz";
import { sum, type AreaProps } from "./types";

const CH_COLORS = ["var(--c)", "#9fd6f0", "#c8b4f0", "#7fd8a4", "#e2a08c"];
// How well each channel tends to convert, relative to the rest. Referrals close best.
const QUALITY: Record<string, number> = { referral: 1.35, direct: 1.12, search: 0.84, "trade shows": 0.7 };

/* Share n out across weights so the parts are whole numbers that add up exactly. */
function apportion(n: number, weights: number[], caps: number[]) {
  const tot = sum(weights) || 1;
  const raw = weights.map((w) => (n * w) / tot);
  const out = raw.map((x, i) => Math.min(caps[i], Math.floor(x)));
  let left = n - sum(out);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as [number, number]).sort((p, q) => q[0] - p[0]);
  for (let k = 0; left > 0 && k < order.length * 3; k++) {
    const i = order[k % order.length][1];
    if (out[i] < caps[i]) {
      out[i]++;
      left--;
    }
  }
  return out;
}

/* Marketing: follow each channel through the funnel, see where the money works,
   and the enquiries trend. Hovering a channel anywhere lights it up everywhere. */
export default function Marketing({ a, color, series }: AreaProps) {
  const fmt = M.fmtFor(a.chartUnit);
  const [active, setActive] = useState<string | null>(null);
  const stages = (a.funnel || []).map((s) => s[0]);
  const totals = (a.funnel || []).map((s) => s[3]);

  const flows: Flow[] = useMemo(() => {
    const base = a.split.map((s) => M.parseNum(s[1]));
    const rows: number[][] = [apportion(totals[0] || sum(base), base, base.map(() => Infinity))];
    for (let s = 1; s < totals.length; s++) {
      const prev = rows[s - 1];
      const w = prev.map((p, i) => p * (QUALITY[a.split[i][0].toLowerCase()] || 1));
      rows.push(apportion(totals[s], w, prev));
    }
    return a.split.map((s, i) => ({ key: s[0], label: s[0], color: CH_COLORS[i] || "var(--neutral)", counts: rows.map((r) => r[i]) }));
  }, [a, totals]);

  const cost = (name: string) => {
    const row = a.table.find((r) => r[0] === name);
    return row ? M.parseNum(row[3]) : 0;
  };
  const points: Point[] = flows.map((f) => {
    const won = f.counts[2] ?? 0;
    const win = f.counts[0] ? (100 * won) / f.counts[0] : 0;
    const c = cost(f.key);
    return {
      key: f.key,
      label: f.label,
      x: c,
      y: win,
      size: f.counts[0],
      color: f.color,
      note: c === 0 ? `${won} won from ${f.counts[0]}, at no cost per enquiry` : `€${(c * f.counts[0]).toLocaleString("en-IE", { maximumFractionDigits: 0 })} spent for ${won} won`,
    };
  });
  const endToEnd = totals.length ? Math.round((100 * totals[totals.length - 1]) / totals[0]) : 0;
  const best = points.slice().sort((p, q) => q.y - p.y)[0];

  return (
    <>
      <div className="ma-row ma-row-a">
        <Card
          title="From channel to repeat order"
          meta="Hover a channel to follow it through every stage"
          style={{ "--i": 0 } as CSSProperties}
          actions={<Chip tone="accent">{endToEnd}% end to end</Chip>}
        >
          <div className="ma-legend" role="group" aria-label="Channels">
            {flows.map((f) => (
              <button
                key={f.key}
                type="button"
                className={active === f.key ? "is-on" : active ? "is-off" : undefined}
                onPointerEnter={() => setActive(f.key)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(f.key)}
                onBlur={() => setActive(null)}
              >
                <i style={{ background: f.color }} />
                {f.label}
              </button>
            ))}
          </div>
          <Alluvial stages={stages} flows={flows} active={active} onActive={setActive} />
        </Card>
        <Card title="Where to spend" meta="Cost per enquiry against win rate, sized by enquiries" style={{ "--i": 1 } as CSSProperties}>
          <Quadrant points={points} xFmt={(n) => "€" + n.toFixed(2)} yFmt={(n) => n.toFixed(0) + "%"} xLabel="Cost per enquiry" yLabel="Win rate" active={active} onActive={setActive} />
          {best && (
            <p className="ma-note">
              <b>{best.label}</b> wins {best.y.toFixed(0)}% of what it brings in. Worth asking happy customers for more of them.
            </p>
          )}
        </Card>
      </div>

      <div className="ma-row ma-row-a">
        <Card title="Enquiries by month" meta="Against the same months last year" style={{ "--i": 2 } as CSSProperties}>
          <TrendChart labels={series.labels} cur={series.cur} prev={series.prev} color={color} fmt={fmt} curLabel="This year" prevLabel="Last year" height={200} />
        </Card>
        <Card title="Channels" meta="Last 30 days" pad={false} style={{ "--i": 3 } as CSSProperties}>
          <div className="ma-ch">
            <div className="ma-ch-row is-head">
              <span>{a.tableCols[0]}</span>
              <span>{a.tableCols[1]}</span>
              <span>{a.tableCols[2]}</span>
              <span>{a.tableCols[3]}</span>
            </div>
            {a.table.map((r, i) => {
              const f = flows.find((x) => x.key === r[0]);
              return (
                <div
                  key={r[0]}
                  className={active === r[0] ? "ma-ch-row is-on" : active ? "ma-ch-row is-off" : "ma-ch-row"}
                  onPointerEnter={() => setActive(r[0])}
                  onPointerLeave={() => setActive(null)}
                  style={{ "--i": i } as CSSProperties}
                >
                  <span className="ma-ch-name">
                    <i style={{ background: f?.color || "var(--neutral)" }} />
                    {r[0]}
                  </span>
                  <span className="ma-num">{r[1]}</span>
                  <span>
                    <Delta text={r[2]} up={!/^[−-]/.test(r[2])} />
                  </span>
                  <span className="ma-num">{r[3]}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </>
  );
}
