import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import "../../../styles/metrics.css";
import "../../../styles/metrics-areas.css";
import "../../../styles/dashboards.css";
import { DASHBOARD_IDEAS } from "../../../logic/data";
import KpiBackdrop from "../KpiBackdrop";
import { ContribGrid, Delta, FlowBands, RankRows, RingSplit, Seg, Spark, StackedCols, TargetBars, TrendChart } from "./charts";
import ActivityDrawer from "./Drawer";
import Development from "./areas/Development";
import Finance from "./areas/Finance";
import Marketing from "./areas/Marketing";
import Operations from "./areas/Operations";
import Sales from "./areas/Sales";
import Support from "./areas/Support";
import type { AreaProps } from "./areas/types";
import * as M from "./model";
import Overview, { type DashLink } from "./Overview";

type Kpi = { label: string; value: string; delta: string; hint: string; remove: () => void };
type Aspect = { id: string; label: string; color: string; custom?: boolean; active: boolean; pick: () => void };

/* Each registered area gets its own dashboard concept; custom filters use the shared layout. */
const CONCEPTS: Record<string, (p: AreaProps) => JSX.Element> = { sales: Sales, development: Development, marketing: Marketing, operations: Operations, finance: Finance, support: Support };

/** Four across at most, and never a lone card on the last row. */
const kpiCols = (n: number) => (n <= 4 ? Math.max(1, n) : n === 5 || n === 6 ? 3 : 4);
const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const isChange = (s: string) => /^[+−-]\s?[€\d]/.test(s);
const rising = (s: string) => /^\+/.test(s);
const HUES = ["#9fd6f0", "#e6c78a", "#c8b4f0", "#7fd8a4", "#e2a08c", "#f0c04b"];
const hue = (s: string) => HUES[[...s].reduce((t, c) => t + c.charCodeAt(0), 0) % HUES.length];

function download(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Dashboards › Metrics. Core KPIs on top, then one area at a time: its trend
   against last year, how it splits, its weekly rhythm, a day-by-day activity grid
   (which opens into the skyline) and the table behind it. Areas, custom filters
   and KPI editing all write through v, so state lives in PulseLogic. */
export default function Metrics({ v }: { v: any }) {
  // Overview is every dashboard at once; the rest are one area (or one added dashboard) each.
  const overview = v.metricsAspect === "overview";
  const a = overview ? null : M.aspectOf(String(v.metricsAspect || ""));
  const color = a?.color || "var(--accent)";
  const [period, setPeriod] = useState("12m");
  const [chip, setChip] = useState("all");
  const [tab, setTab] = useState("all");
  const [drawer, setDrawer] = useState(false);
  // Add dashboard can be pressed from the rail while this page is scrolled: bring the name box to you.
  const nameBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (v.filterMenuOpen) nameBox.current?.focus();
  }, [v.filterMenuOpen]);
  useEffect(() => {
    setChip("all");
    setTab("all");
  }, [v.metricsAspect]);

  const grid = useMemo(() => (a ? M.activity(a) : null), [a?.id]);
  const series = useMemo(() => (a ? M.trend(a) : null), [a?.id]);

  const kpis: Kpi[] = v.kpis || [];
  const keys: string[] = v.kpiKeys || [];
  const aspects: Aspect[] = v.aspects || [];
  const current = aspects.find((x) => x.active);
  const links: DashLink[] = aspects.filter((x) => x.id !== "overview").map((x) => ({ id: x.id, label: x.label, color: x.color, custom: x.custom, pick: x.pick }));
  const ideas = (DASHBOARD_IDEAS as string[]).filter((name) => !aspects.some((x) => x.label.toLowerCase() === name.toLowerCase()));

  const exportCsv = () => {
    if (!a) return;
    download(`metrics-${a.id.toLowerCase().replace(/\W+/g, "-")}.csv`, [
      ["Month", a.chartTitle + " (" + a.chartUnit + ")"],
      ...a.chart.map((c) => [c[0], c[1]]),
      [],
      a.tableCols,
      ...a.table,
    ]);
  };

  return (
    <div className="mx" style={{ "--c": color } as CSSProperties}>
      <div className="mx-in">
      <div className="mx-top" style={{ "--kb": v.kpiBackdrop } as CSSProperties}>
        {v.kpiBackdropOn && (
          <div className="mx-backdrop">
            <KpiBackdrop v={v} />
          </div>
        )}
        <header className="mx-head">
          <div className="mx-head-text">
            <h1>Dashboards</h1>
            <p>Revenue, cash and delivery across the business, set against the same months last year.</p>
          </div>
          <div className="mx-head-actions">
            <button type="button" className={v.kpiEdit ? "mx-btn is-on" : "mx-btn"} onClick={v.toggleKpiEdit} aria-pressed={!!v.kpiEdit}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 20h4L19 9a2.4 2.4 0 0 0-3.4-3.4L4.6 16.6V20Z" />
              </svg>
              {v.kpiEditLabel}
            </button>
            <button type="button" className="mx-btn mx-btn-solid" onClick={exportCsv}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4v11 M7 10l5 5 5-5 M5 20h14" />
              </svg>
              Export
            </button>
          </div>
        </header>

        <div className="mx-controls">
          <Seg
            label="Area"
            value={current ? current.label : ""}
            onPick={(id) => aspects.find((x) => x.label === id)?.pick()}
            items={aspects.map((x) => ({ id: x.label, label: x.label, color: x.color || undefined }))}
          />
          <button type="button" className={v.filterMenuOpen ? "db-add is-on" : "db-add"} onClick={v.toggleFilterMenu} aria-expanded={!!v.filterMenuOpen}>
            <span className="db-add-plus" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                <path d="M12 5v14 M5 12h14" />
              </svg>
            </span>
            Add dashboard
          </button>
          {current?.custom && (
            <button type="button" className="mx-btn" onClick={v.removeDashboard}>
              Remove dashboard
            </button>
          )}
        </div>

        {v.filterMenuOpen && (
          <div className="mx-filter">
            <div className="mx-filter-head">
              <div>
                <b>Add a dashboard</b>
                <p>Name it the way you'd say it: a depot, a customer group, a project. Pulse builds it from the tools it already reads.</p>
              </div>
              <button type="button" className="mx-btn" onClick={v.toggleFilterMenu}>
                Close
              </button>
            </div>
            {ideas.length > 0 && (
              <div className="mx-filter-group">
                <span>Ideas</span>
                <div>
                  {ideas.map((name) => (
                    <button key={name} type="button" className="mx-pill" onClick={() => v.addDashboard?.(name)}>
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mx-filter-new">
              <input value={v.customFilter ?? ""} onChange={v.setCustomFilter} onKeyDown={v.onCustomFilterKey} placeholder="Scotland expansion, late supplier deliveries…" aria-label="Name the new dashboard" ref={nameBox} />
              <button type="button" className="mx-btn mx-btn-accent" onClick={v.addCustomFilter}>
                Create dashboard
              </button>
            </div>
          </div>
        )}

        <section className="mx-kpis" aria-label="Core KPIs" style={{ "--kc": kpiCols(kpis.length), "--kc2": kpis.length === 3 ? 3 : Math.min(2, kpis.length) } as CSSProperties}>
          {kpis.map((k, i) => {
            const dir = M.kpiDir(keys[i]);
            const up = !/^[−-]/.test(k.delta);
            const good = dir === "up";
            return (
              <article key={keys[i] || k.label} className="mx-kpi" style={{ "--i": i } as CSSProperties}>
                <div className="mx-kpi-top">
                  <span>{k.label}</span>
                  <Delta text={k.delta} up={up} good={good} />
                </div>
                <div className="mx-kpi-mid">
                  <span className="mx-kpi-value">{k.value}</span>
                  <Spark values={M.sparkFor(keys[i] || k.label, up ? "up" : "down")} color={good ? color : "var(--bad)"} />
                </div>
                <span className="mx-kpi-hint">{k.hint}</span>
                {v.kpiEdit && (
                  <button type="button" className="mx-kpi-x" onClick={k.remove} aria-label={"Remove " + k.label}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12 M18 6 6 18" />
                    </svg>
                  </button>
                )}
              </article>
            );
          })}
          {kpis.length === 0 && <div className="mx-empty">No KPIs pinned. Use Edit KPIs to add some.</div>}
        </section>
        {v.kpiEdit && (
          <div className="mx-kpi-add">
            <span>Add a KPI</span>
            {(v.kpiChoices || []).map((c: { label: string; add: () => void }) => (
              <button key={c.label} type="button" className="mx-pill" onClick={c.add}>
                + {c.label}
              </button>
            ))}
            {v.noKpiChoices && <span className="mx-muted">Every KPI is pinned.</span>}
          </div>
        )}
      </div>

      {overview ? (
        <Overview dashboards={links} onAdd={v.toggleFilterMenu} />
      ) : a && series && grid ? (
        CONCEPTS[a.id] ? (
          <>
            <AreaHead a={a} color={color} />
            {(() => {
              const Concept = CONCEPTS[a.id];
              return <Concept key={a.id} a={a} color={color} series={series} grid={grid} openDrawer={() => setDrawer(true)} />;
            })()}
          </>
        ) : (
          <AreaView key={a.id} a={a} color={color} series={series} grid={grid} period={period} setPeriod={setPeriod} chip={chip} setChip={setChip} tab={tab} setTab={setTab} openDrawer={() => setDrawer(true)} />
        )
      ) : (
        <div className="mx-card mx-empty-card">
          <b>Nothing to show on this dashboard yet</b>
          <p>Pick a dashboard above, or name a new one under Add dashboard.</p>
        </div>
      )}

      </div>
      {/* Portalled to the themed root: the page's own entrance animation would
          otherwise trap a fixed sheet inside the scrolling column. */}
      {drawer && a && grid && createPortal(<ActivityDrawer aspect={a} grid={grid} color={color} onClose={() => setDrawer(false)} />, document.querySelector("[data-theme]") || document.body)}
    </div>
  );
}

function AreaHead({ a, color }: { a: M.Aspect; color: string }) {
  return (
    <div className="mx-sec">
      <i className="mx-sec-sq" style={{ background: color }} />
      <h2>{a.label}</h2>
      <p>{a.description}</p>
      <span className="mx-owner">
        <span className="mx-av" style={{ background: hue(a.owner) }}>
          {M.initials(a.owner)}
        </span>
        {titleCase(a.owner)}
      </span>
    </div>
  );
}

function AreaView({ a, color, series, grid, period, setPeriod, chip, setChip, tab, setTab, openDrawer }: {
  a: M.Aspect;
  color: string;
  series: { labels: string[]; cur: number[]; prev: number[] };
  grid: M.Grid;
  period: string;
  setPeriod: (p: string) => void;
  chip: string;
  setChip: (c: string) => void;
  tab: string;
  setTab: (t: string) => void;
  openDrawer: () => void;
}) {
  const fmt = M.fmtFor(a.chartUnit);
  const eur = /^EUR/.test(a.chartUnit);
  const noun = M.nounOf(a);
  const n = period === "6m" ? 6 : series.cur.length;
  const labels = series.labels.slice(-n);
  const cur = series.cur.slice(-n);
  const prev = series.prev.slice(-n);

  // The hero is the metric the monthly line is measuring; the other three sit underneath.
  const last = series.cur[series.cur.length - 1];
  const heroIdx = Math.max(0, a.metrics.findIndex((m) => Math.abs(M.parseNum(m[1]) / (eur ? 1000 : 1) - last) <= Math.max(1, last * 0.03)));
  const hero = a.metrics[heroIdx];
  const rest = a.metrics.filter((_, i) => i !== heroIdx).slice(0, 3);
  // Whether a rise is good news for this area, read off the hero metric's own seed.
  const moreGood = !/^[−-]/.test(hero[2]) === (hero[3] === "up");
  const trendTitle = a.kind === "funnel" || a.kind === "rows" ? noun.grid + " by month" : a.chartTitle;
  const yoy = M.pctChange(cur.reduce((t, x) => t + x, 0), prev.reduce((t, x) => t + x, 0));

  // Split: shares come from the values themselves, so the rings always add up.
  const nums = a.split.map((s) => M.parseNum(s[1]));
  const sum = nums.reduce((t, x) => t + x, 0) || 1;
  const shades = [color, "color-mix(in oklab, " + color + " 62%, var(--track))", "color-mix(in oklab, " + color + " 36%, var(--track))", "var(--neutral)"];
  const ringRows = a.split.map((s, i) => ({ key: s[0], value: s[1], share: nums[i] / sum, color: shades[i] || "var(--neutral)" }));
  const euroSplit = /€/.test(a.split[0]?.[1] || "");
  const total = euroSplit ? "€" + (sum / 1000).toFixed(1).replace(/\.0$/, "") + "k" : Math.round(sum).toLocaleString("en-IE");

  // Weekday bars: last full week, filtered by a slice of the split.
  const sh = M.shares(a);
  const factor = chip === "all" ? 1 : sh.find((s) => s.key === chip)?.share || 1;
  const week = grid.lastWeek.map((x) => Math.round(x * factor));
  const weekBefore = grid.weeks[grid.weeks.length - 3].reduce((t, c) => t + (c.v ?? 0), 0) * factor;
  const weekSum = week.reduce((t, x) => t + x, 0);
  const target = Math.max(1, Math.round(((grid.rhythm.slice(0, 5).reduce((t, x) => t + x, 0) / 5) * factor * 1.08)));
  const peak = week.indexOf(Math.max(...week));
  const weekDelta = M.pctChange(weekSum, weekBefore);

  // Table: tabs only when the third column is a change.
  const changeCol = a.tableCols[2] === "Change";
  const rows = a.table.filter((r) => !changeCol || tab === "all" || (isChange(r[2]) && (tab === "up" ? rising(r[2]) : !rising(r[2]))));

  return (
    <>
      <AreaHead a={a} color={color} />

      <div className="mx-row mx-row-a">
        <section className="mx-card mx-trend-card" style={{ "--i": 0 } as CSSProperties}>
          <div className="mx-card-head">
            <h3>{trendTitle}</h3>
            <Seg
              size="sm"
              label="Period"
              value={period}
              onPick={setPeriod}
              items={[
                { id: "6m", label: "6M" },
                { id: "12m", label: "1Y" },
              ]}
            />
          </div>
          <div className="mx-hero">
            <span className="mx-hero-value">{hero[1]}</span>
            <Delta text={hero[2]} up={!/^[−-]/.test(hero[2])} good={hero[3] === "up"} />
            <span className="mx-hero-note">
              {hero[0]} · {hero[4]}
            </span>
            <span className="mx-hero-legend">
              <span>
                <i style={{ background: color }} />
                This year
              </span>
              <span>
                <i className="is-dash" />
                Last year
              </span>
            </span>
          </div>
          <TrendChart labels={labels} cur={cur} prev={prev} color={color} fmt={fmt} moreGood={moreGood} curLabel="This year" prevLabel="Last year" target={a.target} targetLabel={a.targetLabel ? "Target " + a.target : undefined} />
          <div className="mx-hero-foot">
            {rest.map((m) => (
              <div key={m[0]}>
                <span>{m[0]}</span>
                <b>{m[1]}</b>
                <Delta text={m[2]} up={!/^[−-]/.test(m[2])} good={m[3] === "up"} />
              </div>
            ))}
            <div>
              <span>vs last year</span>
              <b>{M.signed(yoy)}</b>
            </div>
          </div>
        </section>

        <section className="mx-card" style={{ "--i": 1 } as CSSProperties}>
          {a.kind === "funnel" && a.funnel ? (
            <>
              <div className="mx-card-head">
                <div>
                  <h3>{a.chartTitle}</h3>
                  <p>Each stage against the one before</p>
                </div>
                <span className="mx-chip mx-chip-accent">{Math.round((100 * a.funnel[a.funnel.length - 1][3]) / a.funnel[0][3])}% end to end</span>
              </div>
              <FlowBands stages={a.funnel} color={color} />
            </>
          ) : (
            <>
              <div className="mx-card-head">
                <div>
                  <h3>{a.splitTitle}</h3>
                  <p>Share of the total</p>
                </div>
                <span className="mx-chip">{a.split.length} parts</span>
              </div>
              <RingSplit rows={ringRows} center={total} centerSub={eur || euroSplit ? "TOTAL" : noun.unit.toUpperCase()} />
            </>
          )}
        </section>
      </div>

      <div className="mx-sec mx-sec-sub">
        <h2>Rhythm and detail</h2>
        <p>
          Day by day over 26 weeks, and the {a.tableCols[0].toLowerCase()}s behind the numbers.
        </p>
      </div>

      <div className="mx-row mx-row-b">
        <section className="mx-card" style={{ "--i": 2 } as CSSProperties}>
          {a.kind === "stacked" && a.stacked && a.legend ? (
            <>
              <div className="mx-card-head">
                <h3>{a.chartTitle}</h3>
                <span className="mx-chip">Last 8 months</span>
              </div>
              <StackedCols cols={a.stacked} legend={a.legend} color={color} />
            </>
          ) : a.kind === "rows" && a.rows ? (
            <>
              <div className="mx-card-head">
                <h3>{a.chartTitle}</h3>
                <span className="mx-chip">30 days</span>
              </div>
              <RankRows rows={a.rows} color={color} />
            </>
          ) : (
            <>
              <div className="mx-card-head">
                <h3>{noun.week}</h3>
                <span className="mx-muted">last full week</span>
              </div>
              <div className="mx-week-sum">
                <b>{weekSum.toLocaleString("en-IE")}</b>
                <small>{noun.unit}</small>
                <Delta text={M.signed(weekDelta)} up={weekDelta >= 0} good={weekDelta >= 0 === moreGood} />
              </div>
              <div className="mx-chips" role="group" aria-label="Slice">
                {[{ key: "all", label: "All" }].concat(sh.slice(0, 3).map((s) => ({ key: s.key, label: s.key }))).map((c) => (
                  <button key={c.key} type="button" className={chip === c.key ? "mx-pill is-on" : "mx-pill"} onClick={() => setChip(c.key)}>
                    {c.label}
                  </button>
                ))}
              </div>
              <TargetBars values={week} labels={M.DAYS} target={target} color={color} fmt={(x) => Math.round(x).toLocaleString("en-IE")} unit={noun.unit} peak={peak} />
            </>
          )}
        </section>

        <section className="mx-card mx-cg-card" style={{ "--i": 3 } as CSSProperties}>
          <div className="mx-card-head">
            <h3>{noun.grid}</h3>
            <button type="button" className="mx-icon-btn" onClick={openDrawer} aria-label={"Open " + noun.grid}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17 17 7 M8 7h9v9" />
              </svg>
            </button>
          </div>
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
        </section>

        <section className="mx-card mx-table-card" style={{ "--i": 4 } as CSSProperties}>
          <div className="mx-card-head">
            <h3>By {a.tableCols[0].toLowerCase()}</h3>
            <span className="mx-muted">{a.table.length} rows</span>
          </div>
          {changeCol && (
            <div className="mx-tabs" role="tablist" aria-label="Filter rows">
              {[
                ["all", "All"],
                ["up", "Rising"],
                ["down", "Falling"],
              ].map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : undefined} onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="mx-table">
            <div className="mx-table-row is-head">
              <span>{a.tableCols[0]}</span>
              <span>{a.tableCols[1]}</span>
              <span>{a.tableCols[2]}</span>
            </div>
            {rows.map((r, i) => (
              <div key={r[0]} className="mx-table-row" style={{ "--i": i } as CSSProperties}>
                <span className="mx-table-who">
                  <span className="mx-av" style={{ background: hue(r[0]) }}>
                    {M.initials(r[0])}
                  </span>
                  <span>
                    <b>{r[0]}</b>
                    <small>{r[3]}</small>
                  </span>
                </span>
                <span className="mx-num">{r[1]}</span>
                <span>{isChange(r[2]) ? <Delta text={r[2]} up={rising(r[2])} good={rising(r[2])} /> : <span className="mx-chip">{r[2]}</span>}</span>
              </div>
            ))}
            {rows.length === 0 && <div className="mx-table-empty">Nothing {tab === "up" ? "rising" : "falling"} this period.</div>}
          </div>
        </section>
      </div>
    </>
  );
}
