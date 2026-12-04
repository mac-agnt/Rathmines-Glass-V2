/* The demo clock. The whole app reads as Thursday 12 November 2026, 09:00:
   greetings, the top bar, the Brief, the calendar and every age and deadline.
   Imported first in main.tsx so nothing reads the real date before it. */

const RealDate = Date;
const START = new RealDate(2026, 10, 12, 9, 0, 0).getTime();
const OFFSET = START - RealDate.now();

class DemoDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0) super(RealDate.now() + OFFSET);
    else super(...(args as [number]));
  }
  static now() {
    return RealDate.now() + OFFSET;
  }
}
globalThis.Date = DemoDate as DateConstructor;

/** Local "YYYY-MM-DDTHH:MM". */
export type Iso = string;

export const NOW: Iso = "2026-11-12T09:00";
export const TODAY = "2026-11-12";

const p2 = (n: number) => String(n).padStart(2, "0");
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* Maths is done in UTC so a day is always 24 hours. */
export function ms(iso: Iso): number {
  const [d, t = "00:00"] = iso.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  return Date.UTC(y, m - 1, day, hh, mm);
}
export function fromMs(v: number): Iso {
  const d = new RealDate(v);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}
export const dateOf = (iso: Iso) => iso.slice(0, 10);
export const timeOf = (iso: Iso) => iso.slice(11, 16);
export const addDays = (date: string, n: number) => dateOf(fromMs(ms(date) + n * 86400000));
export const addHours = (iso: Iso, h: number) => fromMs(ms(iso) + h * 3600000);
export const weekday = (date: string) => new RealDate(ms(date)).getUTCDay();
export const isWorkday = (date: string) => weekday(date) % 6 !== 0;
export function addWorkdays(date: string, n: number) {
  let d = date;
  let left = n;
  while (left > 0) {
    d = addDays(d, 1);
    if (isWorkday(d)) left--;
  }
  return d;
}
export const daysBetween = (from: Iso, to: Iso = NOW) => Math.round((ms(dateOf(to)) - ms(dateOf(from))) / 86400000);
export const hoursBetween = (from: Iso, to: Iso = NOW) => (ms(to) - ms(from)) / 3600000;
export const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const hhmm = (m: number) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;

export function fmtDate(iso: Iso) {
  const d = new RealDate(ms(iso));
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export function fmtDay(iso: Iso) {
  const date = dateOf(iso);
  if (date === TODAY) return "Today";
  if (date === addDays(TODAY, 1)) return "Tomorrow";
  if (date === addDays(TODAY, -1)) return "Yesterday";
  return fmtDate(date);
}
export const fmtWhen = (iso: Iso) => (iso.length > 10 ? `${fmtDay(iso)} ${timeOf(iso)}` : fmtDay(iso));

/** "3 h ago", "in 2 days". */
export function rel(iso: Iso) {
  const m = Math.round((ms(NOW) - ms(iso)) / 60000);
  const a = Math.abs(m);
  const s = a < 60 ? `${a} min` : a < 1440 ? `${Math.round(a / 60)} h` : `${Math.round(a / 1440)} d`;
  if (a < 1) return "just now";
  return m < 0 ? `in ${s}` : `${s} ago`;
}

/** fmtDay for use mid-sentence: only the relative words are lowered. */
export const dayInText = (d: string) => fmtDay(d).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
export const whenInText = (at: string) => fmtWhen(at).replace(/^(Today|Tomorrow|Yesterday)/, (w) => w.toLowerCase());
