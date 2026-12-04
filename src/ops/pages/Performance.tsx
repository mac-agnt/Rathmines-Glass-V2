/* Business performance: the analytical read. Ruled ledgers and hand-drawn charts,
   every figure computed from the records and openable down to the jobs behind it. */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import "../../styles/ops-plan.css";
import { Btn, Chip, Drawer, Empty, PageHead, SectionHead, Seg } from "../../components/ui";
import { dayInText, addDays, daysBetween, fmtDate, fmtDay, fmtWhen, NOW, TODAY, type Iso } from "../clock";
import { BRANDS } from "../fixtures";
import { goModule, openJob, setUi, useOps } from "../store";
import {
  byId, conversion, customerOf, health, jobOf, jobValue, liveJobs, money, outstandingRows, plural, remakes, revenueBy, STAGE_LABEL,
  stageAge, turnaround, weekly,
} from "../selectors";
import { cx, Sim, useFocus } from "../ui";
import type { BrandId, Job, OpsData, Stage } from "../types";

/* ── derivations (kept in step with the shared selectors) ─────────────── */

type SpanId = "measure" | "quote" | "accept" | "make" | "fit" | "cycle";
const SPANS: Record<SpanId, { from: Stage; to: Stage; queue: Stage[]; go: string; fix: string }> = {
  measure: { from: "enquiry", to: "measured", queue: ["enquiry", "measure"], go: "schedule", fix: "Measuring slots" },
  quote: { from: "measured", to: "quoted", queue: ["measured"], go: "quotes", fix: "Quotation queue" },
  accept: { from: "quoted", to: "deposit", queue: ["quoted", "accepted"], go: "quotes", fix: "Follow ups and deposits" },
  make: { from: "deposit", to: "ready", queue: ["deposit", "production", "qc"], go: "workshop", fix: "Workshop board" },
  fit: { from: "ready", to: "complete", queue: ["ready", "install", "balance"], go: "schedule", fix: "Fitting diary" },
  cycle: { from: "enquiry", to: "complete", queue: [], go: "jobs", fix: "All jobs" },
};
const STEPS: SpanId[] = ["measure", "quote", "accept", "make", "fit"];

const spanJobs = (d: OpsData, id: SpanId) => {
  const { from, to } = SPANS[id];
  return d.jobs.filter((j) => !j.cancelled && j.at[from] && j.at[to] && daysBetween(j.at[to]!) <= 60)
    .map((j) => ({ j, days: daysBetween(j.at[from]!, j.at[to]!) })).sort((a, b) => b.days - a.days);
};
const queueJobs = (d: OpsData, id: SpanId) => liveJobs(d).filter((j) => SPANS[id].queue.includes(j.stage)).sort((a, b) => stageAge(b) - stageAge(a));
const recent = (d: OpsData) => d.jobs.filter((j) => j.at.enquiry && daysBetween(j.at.enquiry) <= 60);
const openEnquiries = (d: OpsData) => d.enquiries.filter((e) => !e.jobId);
const unanswered = (d: OpsData) => d.enquiries.filter((e) => e.status === "new" || e.status === "callback");
const waitingMeasure = (d: OpsData) => queueJobs(d, "measure");
const inWeek = (monday: string, iso?: Iso) => !!iso && iso.slice(0, 10) >= monday && iso.slice(0, 10) <= addDays(monday, 6);
const shortDate = (x: string) => fmtDate(x).replace(/^\w+ /, "");
const weekName = (x: string) => `week of ${shortDate(x)}${addDays(x, 6) >= TODAY ? " (so far)" : ""}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const brandName = (k: string) => BRANDS[k as BrandId]?.name || k;
const euroShort = (c: number) => (c >= 100000 ? `€${Math.round(c / 10000) / 10}k` : `€${Math.round(c / 100)}`);

/* ── drill-down ───────────────────────────────────────────────────────── */

interface Row { key: string; title: string; meta: string; right: string; light?: string; open: () => void }
interface Drill { title: string; sub: string; rows: Row[]; go?: { label: string; run: () => void } }

function drillFor(d: OpsData, key: string, focusIds?: string[]): Drill {
  const [kind, a = "", b = ""] = key.split("|");
  const row = (j: Job, right: string, meta?: string, tab = "overview"): Row => ({
    key: j.id + right, title: customerOf(d, j).name, meta: meta ?? `${j.id} · ${j.title}`, right, light: health(d, j).light, open: () => openJob(j.id, tab),
  });
  const enq = (id: string): Row => {
    const e = byId(d.enquiries, id)!;
    return { key: e.id, title: e.name, meta: `${e.subject} · ${e.channel} · ${fmtWhen(e.at)}`, right: e.status === "new" || e.status === "callback" ? "Unanswered" : "No job", open: () => goModule("desk", { id: e.id }) };
  };
  const module = (id: string, label: string, ids: string[]) => ({ label: `Open ${label.toLowerCase()}`, run: () => goModule(id, { ids, label }) });

  if (kind === "conv") {
    const jobs = recent(d);
    if (a === "enquiries") return { title: "Enquiries in the last 60 days", sub: "Jobs opened from an enquiry, plus enquiries with no job yet.", rows: [...openEnquiries(d).map((e) => enq(e.id)), ...jobs.map((j) => row(j, STAGE_LABEL[j.stage]))] };
    if (a === "measured") return { title: "Reached measurements", sub: "Enquiries from the last 60 days that were measured.", rows: jobs.filter((j) => j.at.measured).map((j) => row(j, fmtDay(j.at.measured!))) };
    if (a === "quoted") return { title: "Reached quotation", sub: "Enquiries from the last 60 days that were quoted.", rows: jobs.filter((j) => j.at.quoted).map((j) => row(j, money(jobValue(d, j)), undefined, "money")) };
    if (a === "won") return { title: "Became paid-deposit jobs", sub: "Enquiries from the last 60 days with a deposit received.", rows: jobs.filter((j) => j.at.deposit).map((j) => row(j, money(jobValue(d, j)), undefined, "money")) };
    return { title: "Not yet converted", sub: "Enquiries from the last 60 days with no deposit so far, including open enquiries.", rows: [...openEnquiries(d).map((e) => enq(e.id)), ...jobs.filter((j) => !j.at.deposit).map((j) => row(j, j.cancelled ? "Cancelled" : STAGE_LABEL[j.stage]))] };
  }
  if (kind === "unanswered") {
    const list = unanswered(d);
    return { title: "Unanswered enquiries", sub: "New or waiting for a callback.", rows: list.map((e) => enq(e.id)), go: module("desk", "Unanswered enquiries", list.map((e) => e.id)) };
  }
  if (kind === "waiting") {
    const list = waitingMeasure(d);
    return { title: "Jobs waiting to be measured", sub: "Enquiry or measure-up stage, longest first.", rows: list.map((j) => row(j, `${plural(stageAge(j), "day")} in stage`, `${j.id} · ${j.nextAction}`, "visits")), go: module("schedule", "Waiting to be measured", list.map((j) => j.id)) };
  }
  if (kind === "queue") {
    const id = a as SpanId, list = queueJobs(d, id), label = turnaround(d).find((t) => t.id === id)!.label;
    return { title: `In progress: ${label.toLowerCase()}`, sub: "Jobs sitting in this step now, longest first.", rows: list.map((j) => row(j, `${plural(stageAge(j), "day")} in stage`, `${j.id} · ${j.nextAction}`)), go: module(SPANS[id].go, SPANS[id].fix, list.map((j) => j.id)) };
  }
  if (kind === "span") {
    const id = a as SpanId, t = turnaround(d).find((x) => x.id === id)!;
    const list = spanJobs(d, id).filter((x) => !b || inWeek(b, x.j.at[SPANS[id].to]));
    return { title: b ? `${t.label}, ${weekName(b)}` : t.label, sub: `Target ${t.target} days. Slowest first.`, rows: list.map((x) => row(x.j, plural(x.days, "day"))) };
  }
  if (kind === "week") {
    const jobs = d.jobs.filter((j) => inWeek(a, a && (b === "completed" ? j.at.complete : j.at.enquiry)));
    return { title: `${b === "completed" ? "Completed" : "Incoming"} jobs, ${weekName(a)}`, sub: b === "completed" ? "Jobs closed in the week." : "Jobs whose enquiry arrived in the week.", rows: jobs.map((j) => row(j, b === "completed" ? money(jobValue(d, j)) : STAGE_LABEL[j.stage])) };
  }
  if (kind === "cash") {
    const pays = d.payments.filter((p) => inWeek(a, p.at));
    return { title: `Payments received, ${weekName(a)}`, sub: "Square and bank transfers on record, simulated.", rows: pays.map((p) => ({ ...row(jobOf(d, p.jobId)!, money(p.amount), `${p.jobId} · ${p.method} · ${fmtDay(p.at)}`, "money"), key: p.id })) };
  }
  if (kind === "rev") {
    const g = revenueBy(d, a as "brand" | "service").find((x) => x.key === b);
    const paid = (id: string) => d.payments.filter((p) => p.jobId === id && daysBetween(p.at) <= 60).reduce((t, p) => t + p.amount, 0);
    return { title: `Revenue: ${a === "brand" ? brandName(b) : b}`, sub: "Payments received in the last 60 days, by job.", rows: (g?.jobs || []).map((id) => ({ id, v: paid(id) })).sort((x, y) => y.v - x.v).map((x) => row(jobOf(d, x.id)!, money(x.v), undefined, "money")) };
  }
  if (kind === "outstanding") {
    const list = outstandingRows(d);
    return { title: "Outstanding payments", sub: "Requested and not yet paid.", rows: list.map((r) => ({ ...row(r.job, money(r.invoice.amount), `${r.invoice.xeroRef} · ${r.invoice.kind} · due ${dayInText(r.invoice.due)}`, "money"), key: r.invoice.id })), go: module("quotes", "Outstanding payments", list.map((r) => r.job.id)) };
  }
  if (kind === "remakes") {
    return { title: "Jobs with a remake cost", sub: "Illustrative extra cost per job.", rows: remakes(d).jobs.map((j) => row(j, money(j.remakeCost || 0), undefined, "make")) };
  }
  const jobs = (focusIds || []).map((id) => jobOf(d, id)).filter(Boolean) as Job[];
  return { title: "Selected jobs", sub: "Opened from another page.", rows: jobs.map((j) => row(j, j.remakeCost ? money(j.remakeCost) : STAGE_LABEL[j.stage])) };
}

/* ── page ─────────────────────────────────────────────────────────────── */

export default function Performance() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("performance");
  const [drill, setDrill] = useState<string | null>(null);
  const [weeks, setWeeks] = useState("8");
  useEffect(() => {
    if (!focus) return;
    if (focus.ids) setDrill("focus");
    else if (focus.id && jobOf(d, focus.id)) openJob(focus.id);
  }, [focus?.seq]);

  const conv = conversion(d);
  const done = d.jobs.filter((j) => !j.cancelled && j.at.complete && daysBetween(j.at.complete) <= 60).length;
  const series = weekly(d, Number(weeks));

  return (
    <div className="ui-page is-wide prf">
      <PageHead
        title="Business performance"
        sub={`${plural(conv.enquiries, "enquiry", "enquiries")} and ${plural(done, "completed job")} in the last 60 days. Illustrative fictional data.`}
      >
        <Seg label="Weeks shown in the weekly charts" size="sm" value={weeks} onPick={setWeeks} items={[{ id: "4", label: "Last 4 weeks" }, { id: "8", label: "Last 8 weeks" }]} />
        <Sim>Fictional records</Sim>
      </PageHead>
      {banner}

      <Ledger d={d} onDrill={setDrill} />

      <div className="prf-two">
        <div>
          <SectionHead title="Enquiry to job" meta="Last 60 days. A job counts once the deposit is in." />
          <Funnel d={d} onDrill={setDrill} />
        </div>
        <div>
          <SectionHead title="Incoming against completed" meta="Jobs per week" />
          <WeeklyBars data={series} onDrill={setDrill} />
        </div>
      </div>

      <Bottleneck d={d} onDrill={setDrill} />
      <Trend d={d} weeks={series.map((s) => s.week)} onDrill={setDrill} />

      <div className="prf-two">
        <div>
          <SectionHead title="Cash received" meta="Per week" />
          <Cash data={series} onDrill={setDrill} />
        </div>
        <Revenue d={d} onDrill={setDrill} />
      </div>

      <Outstanding d={d} onDrill={setDrill} />
      <RemakeTable d={d} onDrill={setDrill} />

      {drill && <DrillDrawer info={drillFor(d, drill, focus?.ids)} onClose={() => { setDrill(null); if (drill === "focus") setUi({ focus: null }); }} onPick={(r) => { setDrill(null); r.open(); }} onGo={(go) => { setDrill(null); go(); }} />}
    </div>
  );
}

function DrillDrawer({ info, onClose, onPick, onGo }: { info: Drill; onClose: () => void; onPick: (r: Row) => void; onGo: (run: () => void) => void }) {
  return (
    <Drawer open onClose={onClose} width={620} title={info.title} sub={`${plural(info.rows.length, "record")}. ${info.sub}`}
      actions={info.go && info.rows.length > 0 ? <Btn size="sm" onClick={() => onGo(info.go!.run)}>{info.go.label}</Btn> : undefined}>
      {!info.rows.length ? <Empty title="No records behind this figure" /> : (
        <div className="prf-drill">
          {info.rows.map((r) => (
            <button key={r.key} type="button" onClick={() => onPick(r)}>
              <i className={r.light ? "op-light is-" + r.light : "op-light is-amber"} />
              <span><b>{r.title}</b><small>{r.meta}</small></span>
              <em>{r.right}</em>
            </button>
          ))}
        </div>
      )}
    </Drawer>
  );
}

/* ── the ledger of headline figures ───────────────────────────────────── */

function Ledger({ d, onDrill }: { d: OpsData; onDrill: (k: string) => void }) {
  const conv = conversion(d);
  const t = Object.fromEntries(turnaround(d).map((x) => [x.id, x]));
  const out = outstandingRows(d);
  const owed = out.reduce((s, r) => s + r.invoice.amount, 0);
  const overdue = out.filter((r) => r.invoice.due < NOW);
  const wait = waitingMeasure(d);
  const un = unanswered(d);
  const stale = un.filter((e) => e.callbackDue && e.callbackDue < NOW).length;
  const re = remakes(d);
  const days = (id: SpanId) => {
    const x = t[id];
    const gap = Math.round((x.days - x.target) * 10) / 10;
    return { value: `${x.days} days`, note: `Target ${x.target} days`, tone: gap > 0 ? (gap / x.target > 0.5 ? "bad" : "warn") : "ok", verdict: gap > 0 ? `${gap} over` : "Within target", drill: "span|" + id } as const;
  };
  const groups: { title: string; rows: { label: string; value: string; note: string; tone: "ok" | "warn" | "bad" | "neutral"; verdict: string; drill: string }[] }[] = [
    {
      title: "Demand", rows: [
        { label: "Enquiry to job conversion", value: `${pct(conv.won, conv.enquiries)}%`, note: `${conv.won} of ${conv.enquiries} enquiries`, tone: "neutral", verdict: "Deposit received", drill: "conv|won" },
        { label: "Unanswered enquiries", value: String(conv.unanswered), note: stale ? `${stale} past the callback time` : "None past the callback time", tone: stale ? "bad" : conv.unanswered ? "warn" : "ok", verdict: conv.unanswered ? "Waiting" : "Clear", drill: "unanswered" },
        { label: "Jobs waiting to be measured", value: String(wait.length), note: wait.length ? `Longest ${plural(stageAge(wait[0]), "day")} in stage` : "Nothing waiting", tone: wait.some((j) => health(d, j).light === "red") ? "bad" : "neutral", verdict: `${wait.filter((j) => health(d, j).light === "red").length} red`, drill: "waiting" },
      ],
    },
    {
      title: "Speed", rows: [
        { label: "Quote turnaround", ...days("quote") },
        { label: "Production turnaround", ...days("make") },
        { label: "Total job cycle", ...days("cycle") },
      ],
    },
    {
      title: "Money and quality", rows: [
        { label: "Outstanding payments", value: money(owed), note: `${plural(out.length, "invoice")} open`, tone: overdue.length ? "bad" : "ok", verdict: overdue.length ? `${overdue.length} overdue` : "None overdue", drill: "outstanding" },
        { label: "Remake frequency", value: `${re.rate}%`, note: `${plural(re.jobs.length, "job")} of those that reached production`, tone: "neutral", verdict: "On record", drill: "remakes" },
        { label: "Remake cost", value: money(re.cost), note: re.jobs.length ? `${money(Math.round(re.cost / re.jobs.length))} per remade job` : "No remakes", tone: "neutral", verdict: "Illustrative", drill: "remakes" },
      ],
    },
  ];
  return (
    <div className="prf-ledger">
      {groups.map((g) => (
        <section key={g.title}>
          <h3>{g.title}</h3>
          {g.rows.map((r) => (
            <button key={r.label} type="button" onClick={() => onDrill(r.drill)}>
              <span className="prf-fig-label">{r.label}</span>
              <b>{r.value}</b>
              <small>{r.note}</small>
              <Chip tone={r.tone}>{r.verdict}</Chip>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

function Funnel({ d, onDrill }: { d: OpsData; onDrill: (k: string) => void }) {
  const c = conversion(d);
  const steps = [["enquiries", "Enquiries", c.enquiries], ["measured", "Measured", c.measured], ["quoted", "Quoted", c.quoted], ["won", "Deposit received", c.won]] as const;
  return (
    <div className="prf-panel">
      {steps.map(([id, label, n], i) => (
        <button key={id} type="button" className="prf-hbar" onClick={() => onDrill("conv|" + id)}>
          <span>{label}</span>
          <span className="prf-track"><i style={{ width: pct(n, c.enquiries) + "%" }} /></span>
          <b>{n}</b>
          <small>{i === 0 ? "start" : `${pct(n, steps[i - 1][2])}% of previous`}</small>
        </button>
      ))}
      <div className="prf-foot">
        <span>{c.enquiries - c.won} not yet converted, {c.unanswered} unanswered.</span>
        <Btn size="sm" variant="ghost" onClick={() => onDrill("conv|lost")}>See them</Btn>
      </div>
    </div>
  );
}

/* ── charts ───────────────────────────────────────────────────────────── */

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => el.clientWidth && setW(el.clientWidth);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const niceMax = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, v)));
  const n = Math.max(1, v) / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10) * p;
};
const press = (run: () => void) => (e: ReactKeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run(); }
};
const H = 210, L = 44, R = 12, T = 18, B = 26;
/** A bar with a rounded data end, square on the baseline. */
const bar = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, h, w / 2);
  return h <= 0 ? "" : `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

function Grid({ max, w, fmt }: { max: number; w: number; fmt: (v: number) => string }) {
  return (
    <g className="prf-gridlines">
      {[0, 0.5, 1].map((f) => {
        const y = T + (H - T - B) * (1 - f);
        return <g key={f}><line x1={L} x2={w - R} y1={y} y2={y} /><text x={L - 8} y={y + 3.5} textAnchor="end">{fmt(max * f)}</text></g>;
      })}
    </g>
  );
}

function WeeklyBars({ data, onDrill }: { data: ReturnType<typeof weekly>; onDrill: (k: string) => void }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...data.map((x) => Math.max(x.incoming, x.completed))));
  const band = (w - L - R) / data.length;
  const bw = Math.min(18, Math.max(5, band / 2 - 5));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const tip = hover === null ? null : data[hover];
  const totals = data.reduce((t, x) => ({ i: t.i + x.incoming, c: t.c + x.completed }), { i: 0, c: 0 });
  return (
    <div className="prf-panel">
      <div className="prf-legend">
        <span><i className="s1" />Incoming, {totals.i}</span>
        <span><i className="s2" />Completed, {totals.c}</span>
        <Btn size="sm" variant="ghost" on={table} aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</Btn>
      </div>
      <div ref={ref} className="prf-chart" onPointerLeave={() => setHover(null)}>
        {table ? (
          <table className="op-table">
            <thead><tr><th>Week</th><th>Incoming</th><th>Completed</th></tr></thead>
            <tbody>{data.map((x) => (
              <tr key={x.week}><td><b>{weekName(x.week)}</b></td>
                <td><button type="button" className="op-link" onClick={() => onDrill(`week|${x.week}|incoming`)}>{x.incoming}</button></td>
                <td><button type="button" className="op-link" onClick={() => onDrill(`week|${x.week}|completed`)}>{x.completed}</button></td></tr>
            ))}</tbody>
          </table>
        ) : (
          <svg width={w} height={H} role="img" aria-label="Incoming and completed jobs per week">
            <Grid max={max} w={w} fmt={(v) => String(Math.round(v))} />
            {data.map((x, i) => {
              const mid = L + band * i + band / 2;
              return (
                <g key={x.week} className={cx("prf-col", hover === i && "is-on")}>
                  <path className="s1" d={bar(mid - bw - 1, y(x.incoming), bw, y(0) - y(x.incoming))} />
                  <path className="s2" d={bar(mid + 1, y(x.completed), bw, y(0) - y(x.completed))} />
                  <text x={mid} y={H - 8} textAnchor="middle">{band > 54 ? shortDate(x.week) : shortDate(x.week).split(" ")[0]}</text>
                  {(["incoming", "completed"] as const).map((k, n) => (
                    <rect key={k} className="prf-hit" x={L + band * i + (n * band) / 2} y={T} width={band / 2} height={H - T - B} role="button" tabIndex={0}
                      aria-label={`${x[k]} ${k} jobs, ${weekName(x.week)}`} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                      onClick={() => onDrill(`week|${x.week}|${k}`)} onKeyDown={press(() => onDrill(`week|${x.week}|${k}`))} />
                  ))}
                </g>
              );
            })}
          </svg>
        )}
        {!table && tip && (
          <div className="prf-tip" style={{ left: Math.min(w - 90, Math.max(90, L + band * hover! + band / 2)) }}>
            <b>{weekName(tip.week)}</b><span><i className="s1" />{tip.incoming} incoming</span><span><i className="s2" />{tip.completed} completed</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Cash({ data, onDrill }: { data: ReturnType<typeof weekly>; onDrill: (k: string) => void }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((x) => x.revenue)) / 100) * 100;
  const band = (w - L - R) / data.length;
  const bw = Math.min(28, Math.max(8, band - 12));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const total = data.reduce((t, x) => t + x.revenue, 0);
  const peak = data.reduce((m, x, i) => (x.revenue > data[m].revenue ? i : m), 0);
  return (
    <div className="prf-panel">
      <div className="prf-legend"><span>{money(total)} received over {data.length} weeks</span></div>
      <div ref={ref} className="prf-chart" onPointerLeave={() => setHover(null)}>
        <svg width={w} height={H} role="img" aria-label="Payments received per week">
          <Grid max={max} w={w} fmt={euroShort} />
          {data.map((x, i) => {
            const mid = L + band * i + band / 2;
            return (
              <g key={x.week} className={cx("prf-col", hover === i && "is-on")}>
                <path className="s1" d={bar(mid - bw / 2, y(x.revenue), bw, y(0) - y(x.revenue))} />
                {(i === peak || i === data.length - 1) && x.revenue > 0 && <text className="val" x={mid} y={y(x.revenue) - 5} textAnchor="middle">{euroShort(x.revenue)}</text>}
                <text x={mid} y={H - 8} textAnchor="middle">{band > 54 ? shortDate(x.week) : shortDate(x.week).split(" ")[0]}</text>
                <rect className="prf-hit" x={L + band * i} y={T} width={band} height={H - T - B} role="button" tabIndex={0} aria-label={`${money(x.revenue)} received, ${weekName(x.week)}`}
                  onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => onDrill("cash|" + x.week)} onKeyDown={press(() => onDrill("cash|" + x.week))} />
              </g>
            );
          })}
        </svg>
        {hover !== null && data[hover] && (
          <div className="prf-tip" style={{ left: Math.min(w - 90, Math.max(90, L + band * hover + band / 2)) }}><b>{weekName(data[hover].week)}</b><span>{money(data[hover].revenue)} received</span></div>
        )}
      </div>
    </div>
  );
}

function Trend({ d, weeks, onDrill }: { d: OpsData; weeks: string[]; onDrill: (k: string) => void }) {
  const [id, setId] = useState<SpanId>("quote");
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const t = turnaround(d).find((x) => x.id === id)!;
  const rows = spanJobs(d, id);
  const points = weeks.map((week) => {
    const list = rows.filter((x) => inWeek(week, x.j.at[SPANS[id].to]));
    return { week, n: list.length, days: list.length ? Math.round((list.reduce((s, x) => s + x.days, 0) / list.length) * 10) / 10 : null };
  });
  const max = niceMax(Math.max(t.target, ...points.map((p) => p.days || 0)) * 1.1);
  const band = (w - L - R) / points.length;
  const x = (i: number) => L + band * i + band / 2;
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const path = points.map((p, i) => (p.days === null ? "" : `${i && points[i - 1].days !== null ? "L" : "M"}${x(i)} ${y(p.days)}`)).join("");
  const lastI = points.map((p) => p.days !== null).lastIndexOf(true);
  const tip = hover === null ? null : points[hover];
  return (
    <>
      <SectionHead title="Turnaround trend" meta="Average days, by the week the step finished"
        actions={<Seg label="Turnaround measure" size="sm" value={id} onPick={(v) => setId(v as SpanId)} items={[{ id: "measure", label: "To measurements" }, { id: "quote", label: "To quotation" }, { id: "make", label: "Production" }, { id: "cycle", label: "Total cycle" }]} />} />
      <div className="prf-panel">
        <div className="prf-legend"><span><i className="s1" />{t.label}, {t.days} days on average</span><span><i className="target" />Target {t.target} days</span></div>
        <div ref={ref} className="prf-chart" onPointerLeave={() => setHover(null)}>
          <svg width={w} height={H} role="img" aria-label={`${t.label} by week`}>
            <Grid max={max} w={w} fmt={(v) => `${Math.round(v * 10) / 10} d`} />
            <line className="prf-target" x1={L} x2={w - R} y1={y(t.target)} y2={y(t.target)} />
            {hover !== null && <line className="prf-cross" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />}
            <path className="prf-line" d={path} />
            {points.map((p, i) => (
              <g key={p.week} className="prf-col">
                {p.days !== null && <circle className="prf-dot" cx={x(i)} cy={y(p.days)} r={hover === i ? 5.5 : 4.5} />}
                {i === lastI && p.days !== null && <text className="val" x={x(i)} y={y(p.days) - 10} textAnchor="middle">{p.days} d</text>}
                <text x={x(i)} y={H - 8} textAnchor="middle">{band > 54 ? shortDate(p.week) : shortDate(p.week).split(" ")[0]}</text>
                <rect className="prf-hit" x={L + band * i} y={T} width={band} height={H - T - B} role="button" tabIndex={0} aria-label={`${weekName(p.week)}: ${p.days === null ? "no jobs" : p.days + " days across " + p.n + " jobs"}`}
                  onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => onDrill(`span|${id}|${p.week}`)} onKeyDown={press(() => onDrill(`span|${id}|${p.week}`))} />
              </g>
            ))}
          </svg>
          {tip && <div className="prf-tip" style={{ left: Math.min(w - 90, Math.max(90, x(hover!))) }}><b>{weekName(tip.week)}</b><span>{tip.days === null ? "No jobs finished this step" : `${tip.days} days, ${plural(tip.n, "job")}`}</span></div>}
        </div>
      </div>
    </>
  );
}

/* ── bottleneck ───────────────────────────────────────────────────────── */

function Bottleneck({ d, onDrill }: { d: OpsData; onDrill: (k: string) => void }) {
  const t = turnaround(d);
  const rows = STEPS.map((id) => {
    const x = t.find((y) => y.id === id)!;
    const queue = queueJobs(d, id);
    return { ...x, id, queue, red: queue.filter((j) => health(d, j).light === "red").length, ratio: x.days / x.target, over: Math.round((x.days - x.target) * 10) / 10 };
  });
  const max = niceMax(Math.max(...rows.map((r) => Math.max(r.days, r.target))));
  const slow = [...rows].sort((a, b) => b.over - a.over)[0];
  const stuck = [...rows].sort((a, b) => b.red - a.red || b.queue.length - a.queue.length)[0];
  return (
    <>
      <SectionHead title="Where the time goes" meta="Completed steps over 60 days beside the work sitting in each step now" />
      <div className="prf-panel">
        <p className="prf-finding">
          {slow.over > 0 ? <>The longest overrun is <b>{slow.label.toLowerCase()}</b>: {slow.days} days against a {slow.target} day target. </> : <>Every step is averaging within its target. </>}
          {stuck.red > 0 ? <>Right now the most late work sits in <b>{stuck.label.toLowerCase()}</b>, with {plural(stuck.red, "job")} red of {stuck.queue.length}.</> : <>Nothing in a queue is red.</>}
        </p>
        <div className="op-scroll">
          <div className="prf-steps">
            <div className="prf-step is-head"><span>Step</span><span>Average days against target</span><span>Gap</span><span>In the step now</span><span>Oldest</span><span /></div>
            {rows.map((r) => (
              <div key={r.id} className={cx("prf-step", r.id === slow.id && slow.over > 0 && "is-worst")}>
                <button type="button" className="op-link" onClick={() => onDrill("span|" + r.id)}>{r.label}</button>
                <button type="button" className="prf-bullet" onClick={() => onDrill("span|" + r.id)} aria-label={`${r.label}: ${r.days} days, target ${r.target}`}>
                  <span className="prf-track"><i className={cx(r.over > 0 && "is-over")} style={{ width: (r.days / max) * 100 + "%" }} /><u style={{ left: (r.target / max) * 100 + "%" }} /></span>
                  <b>{r.days} d</b><small>target {r.target}</small>
                </button>
                <span><Chip tone={r.over <= 0 ? "ok" : r.ratio > 1.5 ? "bad" : "warn"}>{r.over > 0 ? `${r.over} d over` : "Within"}</Chip></span>
                <button type="button" className="op-link" onClick={() => onDrill("queue|" + r.id)}>{plural(r.queue.length, "job")}{r.red ? `, ${r.red} red` : ""}</button>
                <span>{r.queue.length ? plural(stageAge(r.queue[0]), "day") : "None"}</span>
                <Btn size="sm" variant="ghost" disabled={!r.queue.length} title={r.queue.length ? undefined : "Nothing in this step now"} onClick={() => goModule(SPANS[r.id].go, { ids: r.queue.map((j) => j.id), label: r.label })}>{SPANS[r.id].fix}</Btn>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/* ── revenue, payments, remakes ───────────────────────────────────────── */

function Revenue({ d, onDrill }: { d: OpsData; onDrill: (k: string) => void }) {
  const [by, setBy] = useState<"brand" | "service">("brand");
  const rows = revenueBy(d, by);
  const total = rows.reduce((t, r) => t + r.value, 0);
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <SectionHead title="Revenue" meta={`${money(total)} in 60 days`} actions={<Seg label="Group revenue by" size="sm" value={by} onPick={(v) => setBy(v as "brand")} items={[{ id: "brand", label: "By brand" }, { id: "service", label: "By service" }]} />} />
      <div className="prf-panel">
        {!rows.length && <Empty title="No payments in the last 60 days" />}
        {rows.map((r) => (
          <button key={r.key} type="button" className="prf-hbar" onClick={() => onDrill(`rev|${by}|${r.key}`)}>
            <span>{by === "brand" ? brandName(r.key) : r.key}</span>
            <span className="prf-track"><i style={{ width: (r.value / max) * 100 + "%" }} /></span>
            <b>{money(r.value)}</b>
            <small>{pct(r.value, total)}%, {plural(r.jobs.length, "job")}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function Outstanding({ d, onDrill }: { d: OpsData; onDrill: (k: string) => void }) {
  const rows = outstandingRows(d).sort((a, b) => a.invoice.due.localeCompare(b.invoice.due));
  const total = rows.reduce((t, r) => t + r.invoice.amount, 0);
  const over = rows.filter((r) => r.invoice.due < NOW).reduce((t, r) => t + r.invoice.amount, 0);
  return (
    <>
      <SectionHead title="Outstanding payments" meta={`${money(total)} requested, ${money(over)} past due`} actions={<Btn size="sm" variant="ghost" onClick={() => onDrill("outstanding")}>Open as a list</Btn>} />
      <div className="prf-panel is-flush op-scroll">
        {!rows.length ? <Empty title="Nothing outstanding" /> : (
          <table className="op-table">
            <thead><tr><th>Customer</th><th>Job</th><th>Invoice</th><th>Type</th><th>Due</th><th>Age</th><th className="prf-num">Amount</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const age = daysBetween(r.invoice.due);
                const open = () => openJob(r.job.id, "money");
                return (
                  <tr key={r.invoice.id} className="is-click" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === "Enter" && open()}>
                    <td><b>{customerOf(d, r.job).name}</b></td><td>{r.job.id}</td><td>{r.invoice.xeroRef}</td><td>{r.invoice.kind === "deposit" ? "Deposit" : "Balance"}</td><td>{fmtDay(r.invoice.due)}</td>
                    <td>{r.invoice.due < NOW ? <Chip tone="bad">{age ? plural(age, "day") + " late" : "Late today"}</Chip> : <Chip>Not yet due</Chip>}</td>
                    <td className="prf-num">{money(r.invoice.amount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

function RemakeTable({ d, onDrill }: { d: OpsData; onDrill: (k: string) => void }) {
  const re = remakes(d);
  const rows = [...re.jobs].sort((a, b) => (b.at.production || "").localeCompare(a.at.production || ""));
  const made = d.jobs.filter((j) => j.at.production);
  const services = [...new Set(rows.map((j) => j.service))].map((s) => {
    const list = rows.filter((j) => j.service === s);
    return { s, n: list.length, of: made.filter((j) => j.service === s).length, cost: list.reduce((t, j) => t + (j.remakeCost || 0), 0) };
  }).sort((a, b) => b.cost - a.cost);
  const max = Math.max(1, ...services.map((x) => x.cost));
  return (
    <>
      <SectionHead title="Remakes" meta={`${re.rate}% of jobs that reached production, ${money(re.cost)} illustrative cost`} actions={<Btn size="sm" variant="ghost" onClick={() => onDrill("remakes")}>Open as a list</Btn>} />
      {!rows.length ? <div className="prf-panel"><Empty title="No remakes on record" /></div> : (
        <div className="prf-two is-tight">
          <div className="prf-panel">
            {services.map((x) => (
              <div key={x.s} className="prf-hbar is-static">
                <span>{x.s}</span>
                <span className="prf-track"><i style={{ width: (x.cost / max) * 100 + "%" }} /></span>
                <b>{money(x.cost)}</b>
                <small>{x.n} of {x.of} jobs</small>
              </div>
            ))}
          </div>
          <div className="prf-panel is-flush op-scroll">
            <table className="op-table">
              <thead><tr><th>Customer</th><th>Job</th><th>Reason</th><th className="prf-num">Cost</th></tr></thead>
              <tbody>{rows.map((j) => {
                const reason = d.production.find((p) => p.jobId === j.id && p.reason)?.reason;
                const open = () => openJob(j.id, "make");
                return (
                  <tr key={j.id} className="is-click" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === "Enter" && open()}>
                    <td><b>{customerOf(d, j).name}</b></td><td>{j.id} · {j.service}</td><td>{reason || "Not recorded"}</td><td className="prf-num">{money(j.remakeCost || 0)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
