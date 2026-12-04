/* Metrics: everything the page draws, derived from the aspect seeds in data.js.
   The monthly series, splits, funnels and tables are the seeds as written; the
   daily activity grid, last-year comparison and team rows are generated from a
   seed per aspect, so the same aspect always draws the same picture. */
import { ASPECT_ACTIVITY, ASPECT_DEFS, CONTACTS, KPI_DEFS, synthesizeCustomArea } from "../../../logic/data";

export type Dir = "up" | "down";
export type MetricSeed = [string, string, string, Dir, string, number[]];
export type Aspect = {
  id: string;
  label: string;
  color: string;
  owner: string;
  description: string;
  kind: string;
  chartTitle: string;
  chartUnit: string;
  chart: [string, number, string][];
  splitTitle: string;
  split: [string, string, string, number][];
  tableCols: string[];
  table: string[][];
  metrics: MetricSeed[];
  funnel?: [string, string, string, number][];
  stacked?: [string, number[]][];
  legend?: string[];
  rows?: [string, string, number][];
  target?: number;
  targetLabel?: string;
};

const DEFS = ASPECT_DEFS as unknown as Aspect[];
const KPIS = KPI_DEFS as unknown as Record<string, { label: string; value: string; delta: string; dir: Dir; hint: string }>;

export const aspectOf = (id: string): Aspect | null =>
  DEFS.find((a) => a.id === id) || (synthesizeCustomArea(id) as unknown as Aspect | null);

export const kpiDir = (key: string): Dir => (KPIS[key] ? KPIS[key].dir : "up");

/* mulberry32 over an FNV hash of the seed string. */
export function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Euro series are seeded in thousands. */
export const fmtFor = (unit: string) => {
  const eur = /^EUR/.test(unit);
  return (n: number) => (eur ? "€" + Math.round(n).toLocaleString("en-IE") + "k" : Math.round(n).toLocaleString("en-IE"));
};

export const pctChange = (now: number, before: number) => (before ? ((now - before) / before) * 100 : 0);
export const signed = (n: number, digits = 1) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(digits) + "%";

/** A sparkline for a KPI: drifts the way the KPI moved, with a little weather. */
export function sparkFor(key: string, dir: Dir, n = 14) {
  const r = rng("spark:" + key);
  let v = 50;
  return Array.from({ length: n }, (_, i) => {
    v += (dir === "up" ? 1.6 : -1.4) + (r() - 0.5) * 9;
    return i === 0 ? 50 : v;
  });
}

/** This year against the same months last year. */
export function trend(a: Aspect) {
  const r = rng(a.id + ":prev");
  const cur = a.chart.map((c) => c[1]);
  const prev = cur.map((v) => Math.round(v * (0.8 + r() * 0.14)));
  return { labels: a.chart.map((c) => c[0]), cur, prev };
}

const NOUNS = ASPECT_ACTIVITY as unknown as Record<string, { grid: string; unit: string; week: string; rate: number }>;
export const nounOf = (a: Aspect) => NOUNS[a.id] || { grid: "Matching records", unit: "records", week: "Records by weekday", rate: 5 };

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Cell = { v: number | null; date: Date };
export type Grid = {
  weeks: Cell[][];
  months: { col: number; label: string }[];
  max: number;
  total: number;
  busiest: Cell;
  longest: number;
  current: number;
  weekly: number[];
  weeklyLast: number[];
  rhythm: number[];
  lastWeek: number[];
  mix: { label: string; n: number }[];
  median: number;
};

const ymd = (d: Date) => d.getDate() + " " + MONTHS[d.getMonth()];
export const dayLabel = (d: Date) => DAYS[(d.getDay() + 6) % 7] + " " + ymd(d);

/** Twenty-six weeks of daily counts, ending today. Days after today stay empty. */
export function activity(a: Aspect, weeks = 26): Grid {
  const r = rng(a.id + ":days");
  const base = nounOf(a).rate;
  const W = [1.05, 1.16, 1.1, 1.06, 0.94, 0.3, 0.1];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(today.getDate() - dow - (weeks - 1) * 7);

  const cols: Cell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const g = 0.78 + (w / weeks) * 0.36 + Math.sin(w / 3.2) * 0.08;
    cols.push(
      W.map((k, d) => {
        const date = new Date(start);
        date.setDate(start.getDate() + w * 7 + d);
        const x = base * k * g * (0.5 + r() * 1.0);
        const v = date > today ? null : r() < 0.04 ? 0 : Math.round(x);
        return { v, date };
      }),
    );
  }

  const flat = cols.flat().filter((c) => c.v !== null) as { v: number; date: Date }[];
  const max = Math.max(1, ...flat.map((c) => c.v));
  const total = flat.reduce((t, c) => t + c.v, 0);
  const busiest = flat.reduce((b, c) => (c.v > (b.v ?? -1) ? c : b), flat[0]);
  let longest = 0;
  let run = 0;
  for (const c of flat) {
    run = c.v > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = flat.length - 1; i >= 0 && flat[i].v > 0; i--) current++;

  const months: { col: number; label: string }[] = [];
  cols.forEach((col, i) => {
    const m = col[0].date.getMonth();
    if (i === 0 || m !== cols[i - 1][0].date.getMonth()) months.push({ col: i, label: MONTHS[m] });
  });

  const weekly = cols.map((col) => col.reduce((t, c) => t + (c.v ?? 0), 0));
  const rl = rng(a.id + ":lastyear");
  const weeklyLast = weekly.map((v) => Math.round(v * (0.74 + rl() * 0.2)));
  const recent = cols.slice(-9, -1);
  const rhythm = DAYS.map((_, d) => Math.round((10 * recent.reduce((t, col) => t + (col[d].v ?? 0), 0)) / recent.length) / 10);
  const lastWeek = cols[cols.length - 2].map((c) => c.v ?? 0);

  const edges = [0, Math.ceil(max * 0.2), Math.ceil(max * 0.45), Math.ceil(max * 0.7), Infinity];
  const mix = [
    { label: "0", n: flat.filter((c) => c.v === 0).length },
    ...[0, 1, 2, 3].map((i) => ({
      label: i === 3 ? edges[3] + 1 + "+" : edges[i] + 1 + "–" + edges[i + 1],
      n: flat.filter((c) => c.v > edges[i] && c.v <= edges[i + 1]).length,
    })),
  ];
  const sorted = flat.map((c) => c.v).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)] || 0;

  return { weeks: cols, months, max, total, busiest, longest, current, weekly, weeklyLast, rhythm, lastWeek, mix, median };
}

/** Colour step 0 to 4 for a count, the way a contribution graph reads. */
export const level = (v: number | null, max: number) => (v === null ? -1 : v <= 0 ? 0 : v < max * 0.25 ? 1 : v < max * 0.5 ? 2 : v < max * 0.75 ? 3 : 4);

/** Relative weights from the split seed, used by the weekday filter chips. */
export function shares(a: Aspect) {
  const raw = a.split.map((s) => parseFloat(s[2]) || 0);
  const sum = raw.reduce((t, x) => t + x, 0) || 1;
  return a.split.map((s, i) => ({ key: s[0], share: raw[i] / sum }));
}

export const parseNum = (s: string) => {
  const n = parseFloat(String(s).replace(/[^0-9.]/g, "")) || 0;
  return /k/i.test(s) ? n * 1000 : n;
};

/** Who did the work, for the detail drawer. Staff come from the contacts seed. */
export function team(a: Aspect, total: number) {
  const r = rng(a.id + ":team");
  const staff = (CONTACTS as unknown as string[][]).filter((c) => c[4] === "staff").slice(0, 4);
  const w = staff.map(() => 0.6 + r());
  const sum = w.reduce((t, x) => t + x, 0);
  return staff
    .map((c, i) => ({
      name: c[0],
      role: c[1],
      color: c[5],
      done: Math.round((total * w[i]) / sum),
      onTime: Math.round(84 + r() * 14),
      pace: (1.4 + r() * 1.6).toFixed(1) + "d",
      bars: Array.from({ length: 8 }, () => 0.25 + r() * 0.75),
    }))
    .sort((x, y) => y.done - x.done);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
