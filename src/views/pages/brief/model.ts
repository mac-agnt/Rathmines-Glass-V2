import { BRIEF_SOURCES, BRIEF_WORDS } from "../../../logic/briefData";
import { AGENT_DEFS } from "../../../logic/data";
import type { OpsData } from "../../../ops/types";
import * as Cal from "../work/calendar/model";
import { buildBrief, type Words } from "./build";

/* Types, text tokens and derived values for Home › Brief. The content is built in build.ts. */

export type Status = "calm" | "watch" | "act";
export type Kind = "decision" | "deadline" | "overdue" | "risk";
export type Tone = "up" | "down";
export type Source = { name: string; abbr: string; tint: string; synced: string; failed?: string };
/** done: mark handled with this label · ask: put the question to Helios · go: open the record or run a store action */
export type Action = { label: string; done?: string; ask?: string; go?: () => void };
export type Sync = { inbox?: string; approval?: string };
export type Need = {
  id: string;
  kind: Kind;
  title: string;
  why?: string;
  joined?: [string, string][];
  sources?: string[];
  primary: Action;
  secondary?: Action;
  sync?: Sync;
  /** Set when the records show it is handled, with what happened. */
  closed?: string;
  /** Its clause in the headline, its voice line and how urgent it is. */
  line: string;
  speak: string;
  light: "red" | "amber";
};
export type Priority = { id: string; text: string; when: string; go: () => void };
export type Stat = { label: string; value: string; delta: string; tone: Tone; note: string; source: string; spark: number[] };
export type TagTone = "ok" | "warn" | "bad" | "accent" | "neutral";
/** One thing that happened in an area, explained: who, what, why it matters, one action. */
export type Item = {
  id: string;
  who: string;
  org?: string;
  person?: string;
  initials?: string;
  tint?: string;
  at: string;
  tag: [string, TagTone];
  title: string;
  text: string;
  note?: string;
  source: string;
  action?: Action;
  sync?: Sync;
};
export type AreaId = "inbox" | "messages" | "money" | "customers" | "operations";
export type Area = {
  id: AreaId;
  title: string;
  tab: string;
  sources: string[];
  summary: string;
  footer?: string;
  numbers?: Stat[];
  items: Item[];
};
export type TeamState = "in" | "free" | "out" | "stretched";
export type TeamNote = { who: string; state: TeamState; note: string };
export type AgentNote = { id: string; did: string; mins: number };
export type Line = { target: string; text: string };
export type BriefData = {
  compiledAt: string;
  readMins: number;
  status: Status;
  headline: string;
  needs: Need[];
  priorities: Priority[];
  areas: Area[];
  team: { summary: string; people: TeamNote[] };
  agents: AgentNote[];
  clear: string[];
  voice: { lang: string[]; rate: number; script: Line[] };
};
type AgentDef = { id: string; name: string; shape: string; tint: string };

export const WORDS = BRIEF_WORDS as unknown as Words;
export const build = (d: OpsData) => buildBrief(d, WORDS);
export const SOURCES = BRIEF_SOURCES as Record<string, Source>;
export const PEOPLE = Cal.PEOPLE;
/* Used if an agent is missing from AGENT_DEFS, so its face and name still show. */
const AGENT_NAMES: Record<string, AgentDef> = {
  enquiry: { id: "enquiry", name: "Enquiry Agent", shape: "crown-pebble", tint: "#10282a" },
  operations: { id: "operations", name: "Operations Agent", shape: "shield", tint: "#1b2430" },
  dispatch: { id: "dispatch", name: "Dispatch Agent", shape: "low-dome", tint: "#2b1b1e" },
  quotation: { id: "quotation", name: "Quotation Agent", shape: "executive-capsule", tint: "#2a2118" },
  comms: { id: "comms", name: "Customer Communications Agent", shape: "offset-pebble", tint: "#241b2e" },
};
export const agentById = (id: string): AgentDef | undefined => (AGENT_DEFS as unknown as AgentDef[]).find((a) => a.id === id) || AGENT_NAMES[id];

/* ---------- text ---------- */

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Fills {today}, {in:N} and {owner}, so the seed always reads as this morning. */
export function fill(text: string, owner: string, now: Date = new Date()): string {
  return text
    .replace(/\{today\}/g, DAY[now.getDay()])
    .replace(/\{in:(\d+)\}/g, (_m: string, n: string) => DAY[(now.getDay() + Number(n)) % 7])
    .replace(/\{owner\}/g, owner);
}

export const dateLine = (now: Date = new Date()) => DAY[now.getDay()] + " " + now.getDate() + " " + Cal.MONTH[now.getMonth()];

export const clock = (now: Date = new Date()) => String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");

/** "backups, payroll, VAT and insurance cover" */
export const listJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);

export const fmtMins = (m: number) => (m < 60 ? m + " min" : Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : ""));

/* ---------- needs ---------- */

/** Handled here, or through the inbox item or approval it is tied to. Works for needs and area items. */
export function isDone(
  x: { id: string; sync?: Sync },
  done: Record<string, string>,
  resolved: Record<string, unknown>,
  approved: Record<string, unknown>,
): boolean {
  if (done[x.id]) return true;
  const s = x.sync;
  return !!(s && ((s.inbox && resolved[s.inbox]) || (s.approval && approved[s.approval])));
}

export const doneLabel = (id: string, fallback: string | undefined, done: Record<string, string>) => done[id] || fallback || "Handled";

/* ---------- sections ---------- */

/** The brief's sections in reading order: the section bar and the voice both follow it. */
export const SECTIONS: { id: string; tab: string }[] = [{ id: "needs", tab: "Needs you" }]
  .concat((["inbox", "messages", "money", "customers", "operations"] as AreaId[]).map((id) => ({ id, tab: WORDS.areas[id].tab })))
  .concat([{ id: "agents", tab: "Agents" }]);

/** Which section a voice line belongs to, so the bar can follow the voice. */
export const sectionOf = (target: string | null): string | null => {
  if (!target) return null;
  if (target.startsWith("n-")) return "needs";
  return SECTIONS.some((s) => s.id === target) ? target : null;
};

/* ---------- coming up (from the Work calendar seed) ---------- */

export type Upcoming = { id: string; kind: Cal.Kind; title: string; note: string; who: string[]; day: string; dayLong: string; time: string; today: boolean };

/** The owner's next meetings, calls and focus blocks from now on. Agent routines are left out. */
export function upcoming(limit = 4, now: Date = new Date()): Upcoming[] {
  const today = Cal.todayDate();
  const mins = now.getHours() * 60 + now.getMinutes();
  const ws = Cal.weekStart(today);
  return Cal.fillWeek(ws).events.concat(Cal.fillWeek(Cal.addDays(ws, 7)).events)
    .filter((e) => e.kind !== "routine" && (e.who || []).includes("me"))
    .map((e) => ({ e, diff: Cal.daysBetween(today, Cal.parse(e.date)) }))
    .filter(({ e, diff }) => diff > 0 || (diff === 0 && e.end > mins))
    .sort((a, b) => a.diff - b.diff || a.e.start - b.e.start)
    .slice(0, limit)
    .map(({ e, diff }) => {
      const long = DAY[Cal.parse(e.date).getDay()];
      return {
        id: e.id, kind: e.kind, title: e.title,
        note: e.place || (e.meet ? "Video call" : Cal.KIND_LABEL[e.kind]),
        who: (e.who || []).filter((w) => w !== "me"),
        day: diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : long.slice(0, 3),
        dayLong: long, time: Cal.hm(e.start), today: diff === 0,
      };
    });
}

/* "10:15" -> "10:15 AM". No full stops: the voice splits sentences on them. */
function spokenTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM");
}

/** The calendar as a sentence, for the {coming} line of the voice script. */
export function sayComing(list: Upcoming[]): string {
  if (!list.length) return "Nothing else in the diary.";
  const when = (u: Upcoming) => (u.today ? "" : u.day === "Tomorrow" ? " tomorrow" : " on " + u.dayLong) + " at " + spokenTime(u.time);
  const [a, b] = list;
  return "On the diary: " + a.title + when(a) + (b ? ", then " + b.title + when(b) : "") + ".";
}

/* ---------- voice note waveform ---------- */

/** Bar heights drawn from the script itself, so the waveform is the brief's own shape. */
export function waveform(lines: Line[], count = 46): number[] {
  const words = lines.map((l) => l.text).join(" ").split(/\s+/).filter(Boolean);
  const per = Math.max(1, words.length / count);
  return Array.from({ length: count }, (_, i) => {
    const chunk = words.slice(Math.floor(i * per), Math.floor((i + 1) * per));
    const avg = chunk.length ? chunk.reduce((s, w) => s + w.length, 0) / chunk.length : 3;
    const texture = ((i * 37) % 11) / 11;
    const envelope = 0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / count);
    return Math.min(1, Math.max(0.16, (((avg - 2) / 7) * 0.65 + texture * 0.35) * envelope + 0.1));
  });
}
