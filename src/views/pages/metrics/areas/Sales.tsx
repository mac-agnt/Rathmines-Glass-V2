import { useMemo, useState, type CSSProperties } from "react";
import { Card, Chip, IconBtn, Seg } from "../../../../components/ui";
import { ContribGrid, Delta, RingSplit } from "../charts";
import * as M from "../model";
import { Leaderboard, MonthBars, TickGauge, type Rank } from "../viz";
import { avg, sum, type AreaProps } from "./types";

const HUES = ["#9fd6f0", "#e6c78a", "#c8b4f0", "#7fd8a4", "#e2a08c"];
/** Thousands of euro, shown as millions once they pass a thousand. */
const big = (k: number) => (k >= 1000 ? "€" + (k / 1000).toFixed(2).replace(/0$/, "") + "m" : "€" + Math.round(k) + "k");

/* Sales: pick a month on the bars and the accounts and channels below re-rank
   for that month. The gauge keeps the year honest against target. */
export default function Sales({ a, color, grid, series, openDrawer }: AreaProps) {
  const fmt = M.fmtFor(a.chartUnit);
  const noun = M.nounOf(a);
  const last = series.cur.length - 1;
  const [period, setPeriod] = useState("12m");
  const [sel, setSel] = useState(last);
  const n = period === "6m" ? 6 : series.cur.length;
  const off = series.cur.length - n;
  const at = sel < off ? last : sel;
  const month = series.labels[at];
  const goal = Math.round((avg(series.cur) * 1.06) / 10) * 10;

  const ytd = sum(series.cur);
  const target = Math.round((ytd * 1.08) / 50) * 50;
  const paced = ytd / target >= 0.9;

  // Each account's month follows the business's month, with its own weather.
  const accounts = useMemo(() => {
    const rows = a.table.map((r, i) => ({ r, base: M.parseNum(r[1]) / 1000, hue: HUES[i % HUES.length] }));
    const scale = (m: number) => series.cur[m] / series.cur[last];
    const val = (i: number, m: number) => {
      const rnd = M.rng(a.id + ":acct:" + i + ":" + m);
      return rows[i].base * scale(m) * (0.72 + rnd() * 0.56);
    };
    return (m: number): { rows: Rank[]; rest: Rank } => {
      const list = rows.map((x, i) => {
        const now = val(i, m);
        const before = m > 0 ? val(i, m - 1) : now;
        return { key: x.r[0], name: x.r[0], sub: x.r[3], value: now, delta: M.pctChange(now, before), color: x.hue };
      });
      const rest = series.cur[m] * 0.42;
      const restBefore = m > 0 ? series.cur[m - 1] * 0.42 : rest;
      return { rows: list, rest: { key: "rest", name: "Every other account", sub: "Trade counter and walk-ins", value: rest, delta: M.pctChange(rest, restBefore), color: "var(--track)" } };
    };
  }, [a, series, last]);

  const channels = useMemo(() => {
    const vals = a.split.map((s, i) => {
      const rnd = M.rng(a.id + ":ch:" + i + ":" + at);
      return M.parseNum(s[1]) * (0.8 + rnd() * 0.4);
    });
    const tot = sum(vals) || 1;
    const shades = [color, `color-mix(in oklab, ${color} 62%, var(--track))`, `color-mix(in oklab, ${color} 36%, var(--track))`, "var(--neutral)"];
    return a.split.map((s, i) => ({ key: s[0], value: fmt((series.cur[at] * vals[i]) / tot), share: vals[i] / tot, color: shades[i] || "var(--neutral)" }));
  }, [a, at, color, fmt, series]);

  const rest = a.metrics.slice(1, 4);
  const mDelta = at > 0 ? M.pctChange(series.cur[at], series.cur[at - 1]) : 0;

  return (
    <>
      <div className="ma-row ma-row-a">
        <Card
          title="Revenue by month"
          meta="Pick a month to see who drove it"
          style={{ "--i": 0 } as CSSProperties}
          actions={
            <Seg
              size="sm"
              label="Period"
              value={period}
              onPick={(p) => {
                setPeriod(p);
                setSel(last);
              }}
              items={[
                { id: "6m", label: "6M" },
                { id: "12m", label: "1Y" },
              ]}
            />
          }
        >
          <div className="ma-hero">
            <b>{fmt(series.cur[at])}</b>
            <Delta text={M.signed(mDelta)} up={mDelta >= 0} />
            <span>{month} revenue{at === last ? ", month to date" : ""}</span>
          </div>
          <MonthBars labels={series.labels.slice(off)} values={series.cur.slice(off)} goal={goal} goalLabel={`Goal ${fmt(goal)}`} fmt={fmt} selected={at - off} onSelect={(i) => setSel(i + off)} color={color} />
        </Card>

        <Card title="Year to target" style={{ "--i": 1 } as CSSProperties} actions={<Chip tone={paced ? "ok" : "warn"} dot>{paced ? "On pace" : "Behind pace"}</Chip>}>
          <TickGauge value={ytd / target} color={color}>
            <b>{big(ytd)}</b>
            <span>of {big(target)} target</span>
            <em>{Math.round((100 * ytd) / target)}%</em>
          </TickGauge>
          <div className="ma-foot">
            {rest.map((m) => (
              <div key={m[0]}>
                <span>{m[0]}</span>
                <b>{m[1]}</b>
                <Delta text={m[2]} up={!/^[−-]/.test(m[2])} good={m[3] === "up"} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="ma-sec">
        <h3>Who drove {month}</h3>
        <span>Accounts and channels re-rank as you pick a month</span>
      </div>

      <div className="ma-row ma-row-b">
        <Card title={`Top accounts · ${month}`} meta="Change on the month before" style={{ "--i": 2 } as CSSProperties}>
          <Leaderboard rows={accounts(at).rows} pinned={accounts(at).rest} fmt={fmt} />
        </Card>
        <Card title={a.splitTitle} meta={`${month}, share of revenue`} style={{ "--i": 3 } as CSSProperties}>
          <RingSplit rows={channels} center={fmt(series.cur[at])} centerSub={month.toUpperCase()} />
        </Card>
        <Card
          title={noun.grid}
          meta="Last 26 weeks"
          className="ma-grid-card"
          style={{ "--i": 4 } as CSSProperties}
          actions={
            <IconBtn label={"Open " + noun.grid} onClick={openDrawer}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17 17 7 M8 7h9v9" />
              </svg>
            </IconBtn>
          }
        >
          <div className="mx-cg-stats">
            <div>
              <b>{grid.total.toLocaleString("en-IE")}</b>
              <span>{noun.unit}</span>
            </div>
            <div>
              <b>{grid.busiest.v}</b>
              <span>busiest day</span>
            </div>
            <div>
              <b>{grid.longest}d</b>
              <span>streak</span>
            </div>
          </div>
          <div className="mx-cg-open" onClick={openDrawer} title="Open as a skyline">
            <ContribGrid grid={grid} unit={noun.unit} />
          </div>
        </Card>
      </div>
    </>
  );
}
