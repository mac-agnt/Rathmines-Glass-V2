import { useEffect, useState } from "react";
import { ITEMS, NOTIFY, OWNER, TEAM_TODAY } from "../../logic/data";
import { CAL_PEOPLE } from "../../logic/calendarData";
import { fillWeek, todayDate, weekStart, ymd, type Ev } from "../pages/work/calendar/model";

/* Derived values for the top-bar island and its Today card, Team today and the
   status control on the rail card. Seeds: NOTIFY, TEAM_TODAY and OWNER in data.js. */

export type Tone = "accent" | "bad" | "warn" | "ok" | "dim";
export type Open = { page: string; extra?: Record<string, unknown>; label?: string };
export type Act = { label: string; done?: string; ask?: string; busy?: string; run?: () => void };
export type Need = {
  key: string;
  /** The agent that raised it (an AGENT_DEFS id). */
  by?: string;
  subject: string;
  title: string;
  meta: string;
  tone: Tone;
  glyph: string;
  raisedAt: number;
  dueAt?: number;
  dueLabel?: string;
  stat?: { n: string; u: string };
  critical: boolean;
  act: Act;
  approval?: string;
  open?: Open;
  /** Still true in the demo records. Once it is not, the need is gone. */
  live?: () => boolean;
};
export type Meeting = { id: string; title: string; start: number; end: number; who: string[]; place?: string; meet?: boolean };
export type Update = { id: string; who: string; person?: string; text: string; at: number; ask?: string; open?: Open };
export type Mode = "available" | "focus" | "away";
export type Status = { mode: Mode; until?: number };
export type Presence = "online" | "away" | "off";
export type Mate = {
  key: string;
  name: string;
  first: string;
  initials: string;
  tint: string;
  role: string;
  where: string;
  seen: number;
  presence: Presence;
  next?: Meeting & { now: boolean; withMe: boolean };
};

export const MIN = 60000;
/* Seeds count from when the app opened, so the demo always reads as this morning. */
const T0 = Date.now();
const round5 = (t: number) => Math.round(t / (5 * MIN)) * 5 * MIN;
const atDay = (day: number, hhmm: string) => {
  const d = todayDate();
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h, m).getTime();
};

export const ME = OWNER as { name: string; initials: string; role: string; org: string; delegate: string };
export const firstName = (name: string) => name.split(" ")[0];

export const GLYPH = {
  bell: "M6 8.5a6 6 0 0 1 12 0c0 6.5 2.6 8.5 2.6 8.5H3.4S6 15 6 8.5Z M10.3 20.5a1.94 1.94 0 0 0 3.4 0",
  meeting: "M8 4v3 M16 4v3 M4.5 9.5h15 M6.4 6h11.2A1.9 1.9 0 0 1 19.5 8v10a1.9 1.9 0 0 1-1.9 1.9H6.4A1.9 1.9 0 0 1 4.5 18V8a1.9 1.9 0 0 1 1.9-2Z",
  call: "M5 4.5h3.6l1.8 4.4-2.3 1.4a10.4 10.4 0 0 0 5.6 5.6l1.4-2.3 4.4 1.8V19a1.5 1.5 0 0 1-1.6 1.5A15.6 15.6 0 0 1 3.5 6.1 1.5 1.5 0 0 1 5 4.5Z",
  focus: "M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.5 8.5 0 1 0 10.8 10.8Z",
  away: "M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z M12 12.8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  clock: "M12 7v5l3.2 2 M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  helios: "M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4-.8L3 21l1.9-4.9A8.3 8.3 0 0 1 4 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z",
  send: "M3.5 12 20.5 4 16 20l-3.4-6.6L3.5 12Z",
  more: "M6 12h.01 M12 12h.01 M18 12h.01",
};

/* ── needs you ─────────────────────────────────────────────────────────── */

type SeedNeed = Omit<Need, "glyph" | "raisedAt" | "dueAt" | "critical" | "subject"> & {
  subject?: string;
  raised: number;
  due?: { in?: number; day?: number; at?: string };
  critical?: boolean;
};
const ITEM = ITEMS as Record<string, { icon: string; importance: string }>;

export const NEEDS: Need[] = (NOTIFY.needs as SeedNeed[]).map((n) => ({
  key: n.key,
  by: n.by,
  subject: n.subject || n.title,
  title: n.title,
  meta: n.meta,
  tone: n.tone,
  glyph: ITEM[n.key]?.icon || GLYPH.bell,
  raisedAt: T0 - n.raised * MIN,
  dueAt: n.due ? (n.due.in != null ? round5(T0 + n.due.in * MIN) : atDay(n.due.day || 0, n.due.at || "17:00")) : undefined,
  dueLabel: n.dueLabel,
  stat: n.stat,
  critical: !!n.critical || ITEM[n.key]?.importance === "critical",
  act: n.act,
  approval: n.approval,
  open: n.open,
  live: n.live,
}));

/** Open needs: not handled here or anywhere else in Pulse, and not snoozed. */
export function openNeeds(resolved: Record<string, boolean>, approved: Record<string, boolean>, snoozed: Record<string, number>, now: number) {
  return NEEDS.filter((n) => (!n.live || n.live()) && !resolved[n.key] && !(n.approval && approved[n.approval]) && !((snoozed[n.key] || 0) > now));
}

/* ── updates ───────────────────────────────────────────────────────────── */

type SeedUpdate = Omit<Update, "at"> & { ago?: number; at?: string; delay?: number };
const toUpdate = (u: SeedUpdate, at: number): Update => ({ id: u.id, who: u.who, person: u.person, text: u.text, at, ask: u.ask, open: u.open });
export const UPDATES: Update[] = (NOTIFY.updates as SeedUpdate[]).map((u) => toUpdate(u, u.at ? atDay(0, u.at) : T0 - (u.ago || 0) * MIN));
const ARR = NOTIFY.arrival as SeedUpdate | undefined;
export const ARRIVAL = ARR ? { update: toUpdate(ARR, T0), delay: (ARR.delay || 40) * 1000 } : null;

/* ── today's calendar ──────────────────────────────────────────────────── */

/** Everything booked today, from Work › Calendar once it has been opened, otherwise from its seed. */
export function eventsToday(calEvents: Ev[], filled: string[]): Ev[] {
  const today = todayDate();
  const ws = weekStart(today);
  const pool = filled.includes(ymd(ws)) ? calEvents : fillWeek(ws).events;
  const key = ymd(today);
  return pool.filter((e) => e.date === key && e.kind !== "routine").sort((a, b) => a.start - b.start);
}
const toMeeting = (e: Ev): Meeting => {
  const base = todayDate().getTime();
  return { id: e.id, title: e.title, start: base + e.start * MIN, end: base + e.end * MIN, who: e.who || [], place: e.place, meet: e.meet };
};
/** The owner's own meetings still to come or under way. */
export const myMeetings = (evs: Ev[], now: number) => evs.filter((e) => (e.who || []).includes("me")).map(toMeeting).filter((m) => m.end > now);

/* ── status: Available, Focus, Away ────────────────────────────────────── */

/** Focus runs to the next meeting when that is within three hours, otherwise for an hour. */
export function focusUntil(meetings: Meeting[], now: number) {
  const next = meetings.find((m) => m.start > now + 15 * MIN);
  return next && next.start - now <= 180 * MIN ? next.start : round5(now + 60 * MIN);
}
export const isQuiet = (s: Status) => s.mode !== "available";

/* ── team today ────────────────────────────────────────────────────────── */

type SeedMate = { who: string; role: string; where: string; seen: number };
const PEOPLE = CAL_PEOPLE as Record<string, { name: string; initials: string; tint: string }>;

export function team(evs: Ev[], now: number): Mate[] {
  return (TEAM_TODAY as SeedMate[]).map((t) => {
    const p = PEOPLE[t.who] || { name: t.who, initials: t.who.slice(0, 2).toUpperCase(), tint: "var(--surface-2)" };
    const mine = evs.filter((e) => (e.who || []).includes(t.who)).map(toMeeting).filter((m) => m.end > now);
    const n = mine[0];
    return {
      key: t.who,
      name: p.name,
      first: firstName(p.name),
      initials: p.initials,
      tint: p.tint,
      role: t.role,
      where: t.where,
      seen: t.seen,
      presence: t.seen <= 15 ? "online" : t.seen <= 90 ? "away" : "off",
      next: n ? { ...n, now: n.start <= now, withMe: n.who.includes("me") } : undefined,
    };
  });
}

/* ── words and numbers ─────────────────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const clock = (t: number) => {
  const d = new Date(t);
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
};
const dayDiff = (t: number, now: number) => {
  const a = new Date(now), b = new Date(t);
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((db - da) / 86400000);
};
/** "Today", "Tomorrow", "Yesterday" or a weekday. */
export const dayWord = (t: number, now: number) => {
  const d = dayDiff(t, now);
  return d === 0 ? "Today" : d === 1 ? "Tomorrow" : d === -1 ? "Yesterday" : DOW[new Date(t).getDay()];
};
/** A time today reads "11:00"; any other day adds the day. */
export const when = (t: number, now: number) => (dayDiff(t, now) === 0 ? clock(t) : dayWord(t, now) + " " + clock(t));
/** A duration in words: "42 min", "1 h 42 min", "3 days". */
export const span = (ms: number) => {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 24) return r ? h + " h " + r + " min" : h + " h";
  const d = Math.round(h / 24);
  return d + (d === 1 ? " day" : " days");
};
/** The same duration as big numbers and small units, for the island's right side. */
export const spanParts = (ms: number): { n: string; u: string }[] => {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 60) return [{ n: String(m), u: "min" }];
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 24) return r ? [{ n: String(h), u: "h" }, { n: String(r), u: "m" }] : [{ n: String(h), u: "h" }];
  const d = Math.round(h / 24);
  return [{ n: String(d), u: d === 1 ? "day" : "days" }];
};
export const seenWord = (mins: number) => (mins <= 3 ? "Active now" : mins < 60 ? "Active " + mins + " min ago" : "Active " + Math.round(mins / 60) + " h ago");

/** Ticks it should fill, from start to end, for where now sits. */
export const progress = (start: number, end: number, now: number) => (end <= start ? 1 : Math.min(1, Math.max(0, (now - start) / (end - start))));

/* ── clock ─────────────────────────────────────────────────────────────── */

/** The current time, refreshed every few seconds so countdowns stay live. */
export function useNow(step = 5000) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setT(Date.now()), step);
    return () => window.clearInterval(id);
  }, [step]);
  return t;
}
