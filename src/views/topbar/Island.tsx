import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import AgentFace, { agentShell } from "../../components/AgentFace";
import { ActorFace, AgentChip, AgentNote, AgentSteps, AgentWash, agentLook } from "../../components/agent";
import { AGENT_DEFS } from "../../logic/data";
import { ORCH } from "../../logic/orgData";
import { Avatar, Btn, Menu, Seg, type MenuItem } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { CAL_PEOPLE } from "../../logic/calendarData";
import type { Ev } from "../pages/work/calendar/model";
import * as M from "./model";
import "../../styles/topbar.css";

/* The top-bar island. At rest it is one pill: the thing that matters most right
   now, its live countdown and how many things need you. Opened, it grows into the
   Today card: that item as a hero with one action, the rest stacked under it,
   what is booked later today, and the updates feed. Acting here clears the same
   inbox item and approval everywhere else in Pulse. */

type Hero = { type: "need"; need: M.Need } | { type: "meeting"; meeting: M.Meeting } | { type: "clear" };
type Notice = { text: string; undo?: () => void };
type PillView = { tone: string; glyph: string; person?: M.Update; title: string; meta: string; stat: { n: string; u: string }[]; p: number };
const PEOPLE = CAL_PEOPLE as Record<string, { name: string; tint: string }>;
const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

function Icon({ d, size = 14, stroke = 1.9 }: { d: string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const lower = (w: string) => (w === "Today" || w === "Tomorrow" || w === "Yesterday" ? w.toLowerCase() : w);
/** "Due in 1 h 42 min", "Due tomorrow 09:00", "Overdue by 12 min", "Failing for 6 h". */
function chipFor(n: M.Need, now: number) {
  if (n.dueAt) {
    const left = n.dueAt - now;
    if (left <= 0) return { text: "Overdue by " + M.span(-left), late: true };
    const word = M.dayWord(n.dueAt, now);
    return { text: word === "Today" ? "Due in " + M.span(left) : "Due " + lower(word) + " " + M.clock(n.dueAt), late: false };
  }
  return { text: (n.tone === "bad" ? "Failing for " : "Raised ") + M.span(now - n.raisedAt) + (n.tone === "bad" ? "" : " ago"), late: n.tone === "bad" };
}
/** The row's left column: a big time and a small word under it. */
function whenCol(n: M.Need, now: number) {
  if (n.dueAt) {
    const word = M.dayWord(n.dueAt, now);
    return { big: M.clock(n.dueAt), small: word === "Today" ? (n.dueAt < now ? "late" : "due") : lower(word) };
  }
  const m = Math.round((now - n.raisedAt) / M.MIN);
  return { big: m < 60 ? m + "m" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d", small: "ago" };
}
const withWho = (m: M.Meeting) => {
  const others = m.who.filter((w) => w !== "me").map((w) => PEOPLE[w]?.name).filter(Boolean);
  return [others.length ? "with " + others.join(", ") : "", m.place || (m.meet ? "Video call" : "")].filter(Boolean).join(" · ");
};

function Ticks({ start, end, now, a, b }: { start: number; end: number; now: number; a: string; b: string }) {
  const n = 34;
  const p = M.progress(start, end, now);
  const on = Math.round(p * n);
  return (
    <div className="isl-ticks" role="img" aria-label={a + ". Now " + M.clock(now) + ". " + b + "."}>
      <div className="isl-ticks-row">
        {Array.from({ length: n }, (_, i) => (
          <i key={i} className={cls(i < on && "is-on", i === Math.max(0, on - 1) && "is-now")} style={{ "--k": i } as CSSProperties} />
        ))}
      </div>
      <div className="isl-ticks-labels">
        <span>{a}</span>
        <b>{"Now " + M.clock(now)}</b>
        <span>{b}</span>
      </div>
    </div>
  );
}

/* The crew: the agents behind the notifications. Helios holds the pill; the agents at work show
   as dots beside it, each item carries the face of the agent that raised it, and one line in
   the card says how many are working (it opens Agents). */
type Agent = { id: string; name: string; shape: string; tint: string; state: string; preview?: string; group?: boolean };
const TEAM = (AGENT_DEFS as Agent[]).filter((a) => !a.group);
const AGENT: Record<string, Agent> = Object.fromEntries(TEAM.map((a) => [a.id, a]));
const AT_WORK = TEAM.filter((a) => a.state === "working" || a.state === "thinking");
const CREW = AT_WORK.concat(TEAM.filter((a) => a.state === "attention" || a.state === "waiting")).slice(0, 4);
/* A need an agent raised is that agent's job once you say yes. These are the steps it shows while it
   does it: open the thing, do what you asked, write it down. */
const stepsFor = (n: M.Need) => ["Opening " + n.subject, n.act.busy || n.act.label, "Leaving it for you to approve"];
const STEP_MS = 850;
const face = (id: string | undefined, size: number) => {
  const a = id ? AGENT[id] : undefined;
  return a ? <AgentFace shape={a.shape} tint={a.tint} state={a.state} size={size} /> : null;
};

export default function Island({ v }: { v: any }) {
  const now = M.useNow(5000);
  const N = v.notify;
  const open = !!v.showNotifs;
  const [status, setStatus] = usePersist<M.Status>("me:status", { mode: "available" });
  const [snoozed, setSnoozed] = usePersist<Record<string, number>>("isl:snoozed", {});
  const [read, setRead] = usePersist<Record<string, boolean>>("isl:read", {});
  const [arrived, setArrived] = usePersist<boolean>("isl:arrived", false);
  const [calEvents] = usePersist<Ev[]>("cal:events", []);
  const [filled] = usePersist<string[]>("cal:filled", []);
  const [tab, setTab] = useState("needs");
  const [promoted, setPromoted] = useState<string | null>(null);
  const [done, setDone] = useState<{ need: M.Need; label: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The agent doing what you just said yes to, and which of its steps it is on.
  const [work, setWork] = useState<{ need: M.Need; at: number } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [flash, setFlash] = useState<M.Update | null>(null);
  const [ping, setPing] = useState(0);
  const [shown, setShown] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const [iw, setIw] = useState(320);
  const pill = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  // The Today card is drawn at the top of the app, over every page, drawer-style, so nothing a page
  // stacks can cover it. `spot` is where the pill sits on screen; the card is laid out from there.
  const wrap = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!shown || !el) return;
    const place = () => {
      const r = el.getBoundingClientRect();
      setSpot((s) => (s && s.left === r.left && s.top === r.top && s.width === r.width && s.height === r.height ? s : { left: r.left, top: r.top, width: r.width, height: r.height }));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [shown]);
  const timers = useRef<number[]>([]);
  const statusRef = useRef(status);
  statusRef.current = status;
  const later_ = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  };
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  /* ── what is true right now ── */
  const evs = M.eventsToday(calEvents, filled);
  const meetings = M.myMeetings(evs, now);
  const all = M.openNeeds(N.resolved, N.approved, snoozed, now);
  const away = status.mode === "away";
  const quiet = M.isQuiet(status);
  const delegated = away ? all.filter((n) => n.approval) : [];
  const needs = away ? all.filter((n) => !n.approval) : all;
  const urgent = needs.filter((n) => n.critical);
  const updates = (arrived && M.ARRIVAL ? [M.ARRIVAL.update] : []).concat(M.UPDATES);
  const unread = updates.filter((u) => !read[u.id]);
  const snoozedNow = M.NEEDS.filter((n) => (!n.live || n.live()) && (snoozed[n.key] || 0) > now && !N.resolved[n.key] && !(n.approval && N.approved[n.approval]));
  const held = needs.filter((n) => !n.critical).length + unread.length;
  const delegate = M.ME.delegate;

  /* A meeting takes the island from 15 minutes before it starts until 10 minutes in,
     so you can still join late; after that what needs you comes back. */
  const imminent = meetings.find((m) => m.start - now <= 15 * M.MIN && now - m.start <= 10 * M.MIN);
  const picked = promoted ? needs.find((n) => n.key === promoted) : undefined;
  /* In Focus or Away the card leads with what broke through, same as the pill. */
  const lead = quiet && urgent.length ? urgent[0] : needs[0];
  const hero: Hero = picked
    ? { type: "need", need: picked }
    : imminent
      ? { type: "meeting", meeting: imminent }
      : lead
        ? { type: "need", need: lead }
        : meetings[0]
          ? { type: "meeting", meeting: meetings[0] }
          : { type: "clear" };
  const rest = needs.filter((n) => hero.type !== "need" || n.key !== hero.need.key);
  const later = meetings.filter((m) => hero.type !== "meeting" || m.id !== hero.meeting.id).slice(0, 3);

  /* Focus ends on its own at the time it was set for. */
  useEffect(() => {
    if (status.mode === "focus" && status.until && now >= status.until) setStatus({ mode: "available" });
  }, [now, status, setStatus]);

  /* One update arrives live, once a session. Focus and Away hold it quietly. */
  useEffect(() => {
    if (arrived || !M.ARRIVAL) return;
    const a = M.ARRIVAL;
    const id = window.setTimeout(() => {
      setArrived(true);
      if (statusRef.current.mode !== "available") return;
      setFlash(a.update);
      setPing((p) => p + 1);
      later_(() => setFlash(null), 5200);
    }, a.delay);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Open and close: measure the pill so the card grows out of it, and keep the
     card mounted long enough to shrink back. */
  useLayoutEffect(() => {
    if (open) {
      if (pill.current) setIw(pill.current.offsetWidth);
      setShown(true);
      setLeaving(false);
      setFlash(null);
      return;
    }
    if (!shown) return;
    setLeaving(true);
    const id = window.setTimeout(() => {
      setShown(false);
      setLeaving(false);
      setPromoted(null);
    }, 170);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (open && shown) panel.current?.focus({ preventScroll: true });
  }, [open, shown]);

  /* ── actions ── */
  const say = (n: Notice, ms = 6000) => {
    setNotice(n);
    later_(() => setNotice((cur) => (cur === n ? null : cur)), ms);
  };
  const finish = (n: M.Need, label: string) => {
    setDone({ need: n, label });
    N.resolve(n.key, n.approval);
    setPromoted(null);
    // An agent's "done" stays a moment longer: it is a face you can read, not a tick that flashes.
    later_(() => setDone((d) => (d && d.need.key === n.key ? null : d)), AGENT[n.by || ""] ? 2600 : 1150);
    say({ text: label + ": " + n.subject, undo: () => N.reopen(n.key, n.approval) });
  };
  const run = (n: M.Need) => {
    if (busy) return;
    if (n.act.ask) return N.ask(n.act.ask);
    // A need with its own action opens the record or drafts in the store; the store decides when it is gone.
    const go = n.act.run;
    if (go && !(n.act.busy && AGENT[n.by || ""])) {
      setPromoted(null);
      N.close();
      return go();
    }
    if (AGENT[n.by || ""]) {
      // The agent that raised it does the work in front of you, step by step, then reports back.
      const steps = stepsFor(n).length;
      setBusy(n.key);
      setWork({ need: n, at: 0 });
      for (let k = 1; k < steps; k++) later_(() => setWork((w) => (w && w.need.key === n.key ? { need: n, at: k } : w)), k * STEP_MS);
      later_(() => {
        setBusy(null);
        setWork(null);
        if (!go) return finish(n, n.act.done || "Done");
        setPromoted(null);
        N.close();
        go();
      }, steps * STEP_MS);
      return;
    }
    if (n.act.busy) {
      setBusy(n.key);
      later_(() => {
        setBusy(null);
        finish(n, n.act.done || "Done");
      }, 1100);
      return;
    }
    finish(n, n.act.done || "Done");
  };
  const snooze = (n: M.Need, until: number) => {
    setSnoozed((s) => ({ ...s, [n.key]: until }));
    setPromoted(null);
    say({
      text: "Snoozed until " + M.when(until, now) + ": " + n.subject,
      undo: () => setSnoozed((s) => {
        const next = { ...s };
        delete next[n.key];
        return next;
      }),
    });
  };
  const unsnoozeAll = () => setSnoozed({});
  const openUpdate = (u: M.Update) => {
    setRead((r) => ({ ...r, [u.id]: true }));
    if (u.ask) N.ask(u.ask);
    else if (u.open) N.go(u.open.page, u.open.extra);
  };
  const markAllRead = () => setRead((r) => updates.reduce((acc, u) => ({ ...acc, [u.id]: true }), { ...r }));
  const startFocus = () => setStatus({ mode: "focus", until: M.focusUntil(meetings, now) });
  const toggle = () => {
    if (flash && !open) {
      setRead((r) => ({ ...r, [flash.id]: true }));
      setTab("updates");
    }
    if (pill.current) setIw(pill.current.offsetWidth);
    v.toggleNotifs();
  };

  const snoozeItems = (n: M.Need): MenuItem[] => {
    const d = new Date(now);
    const afternoon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 14, 0).getTime();
    const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 8, 0).getTime();
    const items: MenuItem[] = [{ label: "Snooze for an hour", onSelect: () => snooze(n, now + 60 * M.MIN) }];
    if (afternoon - now > 90 * M.MIN) items.push({ label: "Snooze until 14:00", onSelect: () => snooze(n, afternoon) });
    items.push({ label: "Snooze until tomorrow", onSelect: () => snooze(n, tomorrow) });
    items.push("divider");
    if (n.open) items.push({ label: n.open.label || "Open", onSelect: () => N.go(n.open!.page, n.open!.extra) });
    if (n.act.ask) items.push({ label: "Mark as done", onSelect: () => finish(n, "Done") });
    return items;
  };

  /* ── the pill ── */
  const pillView = ((): PillView => {
    if (flash) {
      return { tone: "accent", glyph: "", person: flash, title: flash.who, meta: flash.text, stat: [{ n: "New", u: "" }], p: 1 };
    }
    if (quiet && !urgent.length) {
      const until = status.until || now;
      return {
        tone: "dim",
        glyph: away ? M.GLYPH.away : M.GLYPH.focus,
        title: away ? "Away, " + M.firstName(delegate) + " has your approvals" : "Focus until " + M.clock(until),
        meta: held ? held + " held. Anything urgent still reaches you." : "Nothing held. Anything urgent still reaches you.",
        stat: away ? [{ n: String(held), u: "held" }] : M.spanParts(until - now),
        p: away ? 1 : M.progress(until - 60 * M.MIN, until, now),
      };
    }
    const h = quiet && urgent.length ? ({ type: "need", need: urgent[0] } as Hero) : hero;
    if (h.type === "need") {
      const n = h.need;
      const left = n.dueAt ? n.dueAt - now : 0;
      const stat = n.dueAt
        ? left <= 0
          ? [{ n: "Late", u: "" }]
          : left < 20 * 60 * M.MIN
            ? M.spanParts(left)
            : [{ n: M.dayWord(n.dueAt, now).slice(0, 3), u: M.clock(n.dueAt) }]
        : n.stat
          ? [n.stat]
          : [];
      return { tone: n.tone, glyph: n.glyph, title: n.title, meta: n.meta, stat, p: n.dueAt ? M.progress(n.raisedAt, n.dueAt, now) : 1 };
    }
    if (h.type === "meeting") {
      const m = h.meeting;
      const live = m.start <= now;
      return {
        tone: "accent",
        glyph: m.meet ? M.GLYPH.call : M.GLYPH.meeting,
        title: m.title,
        meta: M.clock(m.start) + " to " + M.clock(m.end) + (withWho(m) ? " · " + withWho(m) : ""),
        stat: live ? [{ n: "Now", u: "" }] : M.spanParts(m.start - now),
        p: live ? M.progress(m.start, m.end, now) : M.progress(m.start - 120 * M.MIN, m.start, now),
      };
    }
    return { tone: "ok", glyph: M.GLYPH.check, title: "Nothing needs you", meta: "New items land here first", stat: [], p: 1 };
  })();
  const count = needs.length;
  const R = 15.5, C = 2 * Math.PI * R;
  const label =
    (count ? count + (count === 1 ? " thing needs" : " things need") + " you. " : "Nothing needs you. ") +
    (flash ? "New from " + flash.who + ": " + flash.text : pillView.title + ". " + pillView.meta);

  /* ── the card ── */
  const heroView = (() => {
    // An agent at work: its face, and the three steps rolling past (the one in hand is the bright one).
    if (work) {
      const a = AGENT[work.need.by!];
      return (
        <AgentWash as="article" state="working" strong className="isl-hero is-bot" key={"work-" + work.need.key}>
          <span className="isl-bot-face">
            <AgentFace look="hero" shape={a.shape} tint={a.tint} state="working" size={72} greet={false} />
          </span>
          <div className="isl-bot-body">
            <small>{a.name}</small>
            <AgentSteps steps={stepsFor(work.need)} at={work.at} />
          </div>
        </AgentWash>
      );
    }
    // An agent that has finished: a happy face, what it did, and who is still at work.
    if (done && AGENT[done.need.by || ""]) {
      const a = AGENT[done.need.by!];
      const others = AT_WORK.filter((x) => x.id !== a.id).slice(0, 4);
      return (
        <AgentWash as="article" state="complete" strong className="isl-hero is-bot is-botdone" key={"done-" + done.need.key}>
          <span className="isl-bot-face">
            <AgentFace look="hero" shape={a.shape} tint={a.tint} state="complete" size={72} greet={false} />
          </span>
          <div className="isl-bot-body">
            <h3>{done.label}</h3>
            <p>{done.need.title}. Cleared for this session.</p>
            {others.length > 0 && (
              <div className="isl-bot-chips">
                {others.map((x) => (
                  <AgentChip key={x.id} name={x.name} face={{ shape: x.shape, tint: x.tint, state: x.state }} />
                ))}
              </div>
            )}
          </div>
        </AgentWash>
      );
    }
    // An agent that could not finish: flat eyes, what went wrong in red, and one round button to try again.
    if (!done && hero.type === "need" && hero.need.tone === "bad" && AGENT[hero.need.by || ""]) {
      const n = hero.need;
      const a = AGENT[n.by!];
      return (
        <AgentWash as="article" state="attention" strong className="isl-hero is-bot is-botfail" key={n.key}>
          <span className="isl-bot-face">
            <AgentFace look="hero" shape={a.shape} tint={a.tint} state="attention" size={72} greet={false} />
          </span>
          <div className="isl-bot-body">
            <small>{a.name} could not finish</small>
            <AgentNote title={n.title} reason={n.meta} action={n.act.label} onAction={() => run(n)} />
          </div>
        </AgentWash>
      );
    }
    if (done) {
      return (
        <article className="isl-hero is-done" key={"done-" + done.need.key}>
          <span className="isl-done-mark">
            <Icon d={M.GLYPH.check} size={22} stroke={2.4} />
          </span>
          <h3>{done.label}</h3>
          <p>{done.need.title}. Cleared for this session.</p>
        </article>
      );
    }
    if (hero.type === "need") {
      const n = hero.need;
      const chip = chipFor(n, now);
      return (
        <article className={cls("isl-hero", "tone-" + n.tone)} key={n.key}>
          <div className="isl-hero-top">
            <span className={cls("isl-chip", chip.late && "is-late")}>
              <Icon d={M.GLYPH.clock} size={12} stroke={2.1} />
              {chip.text}
            </span>
            {AGENT[n.by || ""] ? (
              <span className="isl-hero-by" title={"Raised by " + AGENT[n.by!].name}>
                {face(n.by, 26)}
              </span>
            ) : (
              <span className="isl-hero-glyph">
                <Icon d={n.glyph} size={15} />
              </span>
            )}
          </div>
          <h3>{n.title}</h3>
          <p>{n.meta}</p>
          {n.dueAt ? (
            <Ticks start={n.raisedAt} end={n.dueAt} now={now} a={"Raised " + M.when(n.raisedAt, now)} b={(n.dueLabel || "Due") + " " + M.when(n.dueAt, now)} />
          ) : n.stat ? (
            <div className="isl-hero-stat">
              <b>{n.stat.n}</b>
              <span>{n.stat.u}</span>
              <small>{"Since " + M.when(n.raisedAt, now)}</small>
            </div>
          ) : null}
          <div className="isl-hero-acts">
            <button type="button" className="isl-go" onClick={() => run(n)} disabled={busy === n.key}>
              {busy === n.key ? (
                <>
                  <span className="isl-spin" aria-hidden="true" />
                  {n.act.busy}
                </>
              ) : (
                <>
                  {n.act.label}
                  <Icon d={n.act.ask ? M.GLYPH.helios : M.GLYPH.arrow} size={14} stroke={2.2} />
                </>
              )}
            </button>
            <Menu
              align="end"
              label={"More for " + n.title}
              items={snoozeItems(n)}
              trigger={(o, t) => (
                <button type="button" className="isl-later-btn" aria-expanded={o} onClick={t}>
                  Later
                  <Icon d="m6 9 6 6 6-6" size={12} stroke={2.2} />
                </button>
              )}
            />
          </div>
        </article>
      );
    }
    if (hero.type === "meeting") {
      const m = hero.meeting;
      const live = m.start <= now;
      const dayStart = evs.length ? Math.min(...evs.map((e) => e.start)) : 8 * 60;
      const startOfDay = new Date(now).setHours(0, 0, 0, 0) + dayStart * M.MIN;
      return (
        <article className="isl-hero tone-accent" key={m.id}>
          <div className="isl-hero-top">
            <span className="isl-chip">
              <Icon d={M.GLYPH.clock} size={12} stroke={2.1} />
              {live ? "Now · ends " + M.clock(m.end) : "Up next · in " + M.span(m.start - now)}
            </span>
            <span className="isl-hero-glyph">
              <Icon d={m.meet ? M.GLYPH.call : M.GLYPH.meeting} size={15} />
            </span>
          </div>
          <h3>{m.title}</h3>
          <p>{M.clock(m.start) + " to " + M.clock(m.end) + (withWho(m) ? " · " + withWho(m) : "")}</p>
          {live ? (
            <Ticks start={m.start} end={m.end} now={now} a={"Started " + M.clock(m.start)} b={"Ends " + M.clock(m.end)} />
          ) : (
            <Ticks start={Math.min(startOfDay, now)} end={m.start} now={now} a={"Day started " + M.clock(Math.min(startOfDay, now))} b={"Starts " + M.clock(m.start)} />
          )}
          <div className="isl-hero-acts">
            <button type="button" className="isl-go" onClick={() => N.go("Work", { workSection: "schedules" })}>
              Open in calendar
              <Icon d={M.GLYPH.arrow} size={14} stroke={2.2} />
            </button>
          </div>
        </article>
      );
    }
    return (
      <article className="isl-hero is-clear" key="clear">
        <span className="isl-done-mark">
          <Icon d={M.GLYPH.check} size={22} stroke={2.4} />
        </span>
        <h3>Nothing needs you</h3>
        <p>Nothing else is booked today either. New items land here first.</p>
      </article>
    );
  })();

  const needsWord = count ? count + (count === 1 ? " needs you" : " need you") : "all clear";

  // Helios wears the day: worried when something has failed, looking at you while things wait on
  // you, at work while the crew is busy, pleased when it is all clear, and resting while you focus.
  const mood = quiet ? "idle" : pillView.tone === "bad" ? "attention" : count > 0 ? "waiting" : AT_WORK.length ? "working" : "complete";
  const [ask, setAsk] = useState("");
  // The card opens on what matters: the one thing in hand and the next three. The rest is one tap away.
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!shown) setMore(false);
  }, [shown]);
  const sendAsk = () => {
    const q = ask.trim();
    if (!q) return;
    setAsk("");
    N.ask(q);
  };

  return (
    <div className="isl-wrap" ref={wrap}>
      <button
        ref={pill}
        type="button"
        className={cls("isl", "tone-" + pillView.tone, shown && "is-open")}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        key={"ping" + ping}
        data-ping={ping ? "1" : undefined}
      >
        <span className="isl-ring">
          <svg className="isl-arc" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r={R} className="isl-arc-track" />
            <circle cx="18" cy="18" r={R} className="isl-arc-fill" strokeDasharray={C} strokeDashoffset={C * (1 - pillView.p)} />
          </svg>
          {work ? (
            // The agent doing the job you just approved takes the pill until it is done.
            <span className="isl-disc is-face">
              <AgentFace look="hero" bare shape={AGENT[work.need.by!].shape} tint={AGENT[work.need.by!].tint} state="working" size={24} greet={false} />
            </span>
          ) : pillView.person && agentLook(pillView.person.who) ? (
            // News from an agent arrives with its face, not initials.
            <span className="isl-disc is-face">
              <ActorFace name={pillView.person.who} size={22} />
            </span>
          ) : pillView.person ? (
            <span className="isl-disc is-person" style={{ background: PEOPLE[pillView.person.person || ""]?.tint }}>
              {pillView.person.who.split(" ").map((w) => w[0]).join("").slice(0, 2)}
            </span>
          ) : (
            // Helios holds whatever matters most now, and wears how the day is going.
            <span className="isl-disc is-face">
              <AgentFace look="hero" bare shape={ORCH.shape} tint={ORCH.tint} state={mood} size={24} greet={false} />
            </span>
          )}
          {count > 0 && !flash && !quiet && <i className="isl-count">{count}</i>}
        </span>
        {work ? (
          <span className="isl-text is-work" key={"work-" + work.need.key}>
            <b>{AGENT[work.need.by!].name}</b>
            <AgentSteps steps={stepsFor(work.need)} at={work.at} solo />
          </span>
        ) : (
          <span className="isl-text" key={pillView.title}>
            <b>{pillView.title}</b>
            <small>{pillView.meta}</small>
          </span>
        )}
        {!work && pillView.stat.length > 0 && (
          <span className="isl-stat" key={"s" + pillView.title}>
            {pillView.stat.map((s, i) => (
              <span key={i}>
                <b>{s.n}</b>
                {s.u && <small>{s.u}</small>}
              </span>
            ))}
          </span>
        )}
        {CREW.length > 0 && !quiet && (
          <span className="isl-crew" aria-hidden="true">
            {CREW.map((a, k) => (
              <i key={a.id} className={a.state === "working" || a.state === "thinking" ? "is-busy" : undefined} style={{ "--c": agentShell(a.tint), "--k": k } as CSSProperties} />
            ))}
          </span>
        )}
      </button>
      <span className="isl-live" aria-live="polite">
        {flash ? "New from " + flash.who + ": " + flash.text : ""}
      </span>

      {shown && spot && createPortal(
        <div className="isl-wrap isl-port" style={spot}>
          <div className="isl-catch" onClick={() => v.closeNotifs()} />
          <section
            ref={panel}
            tabIndex={-1}
            className={cls("isl-panel", leaving && "is-leaving")}
            role="dialog"
            aria-label={"Today, " + needsWord}
            style={{ "--iw": iw + "px" } as CSSProperties}
          >
            <header className="isl-head" style={{ "--i": 0 } as CSSProperties}>
              <div className="isl-title">
                <b>Today</b>
                <span>{needsWord}</span>
              </div>
            </header>
            <div className="isl-tabs" style={{ "--i": 1 } as CSSProperties}>
              <Seg
                size="sm"
                label="Show"
                value={tab}
                onPick={setTab}
                items={[
                  { id: "needs", label: "Needs you", count: count ? String(count) : "" },
                  { id: "updates", label: "Updates", count: unread.length ? String(unread.length) : "" },
                ]}
              />
              <Menu
                align="end"
                label="Today options"
                items={[
                  status.mode === "focus"
                    ? { label: "End focus", onSelect: () => setStatus({ mode: "available" }) }
                    : { label: "Focus until " + M.clock(M.focusUntil(meetings, now)), onSelect: startFocus },
                  { label: "Mark all updates read", onSelect: markAllRead },
                  "divider",
                  { label: "All activity", onSelect: () => N.go("Activity") },
                ]}
                trigger={(o, t) => (
                  <button type="button" className="isl-icon" aria-label="Today options" aria-expanded={o} onClick={t}>
                    <Icon d={M.GLYPH.more} size={16} stroke={2.6} />
                  </button>
                )}
              />
            </div>

            {quiet && (
              <div className="isl-quiet" style={{ "--i": 2 } as CSSProperties}>
                <Icon d={away ? M.GLYPH.away : M.GLYPH.focus} size={14} />
                <span>
                  {away
                    ? M.firstName(delegate) + " has your approvals. Anything urgent still reaches you."
                    : "Focus until " + M.clock(status.until || now) + ". Only urgent items reach you."}
                </span>
                <Btn size="sm" onClick={() => setStatus({ mode: "available" })}>
                  {away ? "I'm back" : "End focus"}
                </Btn>
              </div>
            )}

            <div className="isl-body" style={{ "--i": 2 } as CSSProperties}>
              {tab === "needs" ? (
                <>
                  {heroView}
                  {rest.length > 0 && (
                    <div className="isl-rows">
                      {(more ? rest : rest.slice(0, 3)).map((n, i) => {
                        const w = whenCol(n, now);
                        return (
                          <div className="isl-row" key={n.key} style={{ "--i": i } as CSSProperties}>
                            <button type="button" className="isl-row-main" onClick={() => setPromoted(n.key)} title={n.meta}>
                              <span className="isl-row-by">{face(n.by, 24) || <i className={cls("isl-row-dot", n.tone === "bad" && "is-bad")} />}</span>
                              <span className="isl-row-text">
                                <b>{n.title}</b>
                              </span>
                              <span className={cls("isl-row-when", n.tone === "bad" && "is-bad")}>{w.big + " " + w.small}</span>
                            </button>
                            <Btn size="sm" onClick={() => run(n)} disabled={busy === n.key}>
                              {busy === n.key ? n.act.busy : n.act.label}
                            </Btn>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {delegated.length > 0 && (
                    <p className="isl-note">
                      {delegated.length === 1 ? "1 approval is" : delegated.length + " approvals are"} with {delegate} while you are away.
                    </p>
                  )}
                  {more && later.length > 0 && (
                    <section className="isl-later">
                      <h4>
                        Later today <span>{later.length}</span>
                      </h4>
                      {later.map((m) => {
                        const soon = m.start > now && m.start - now <= 180 * M.MIN;
                        return (
                          <button type="button" className="isl-row-main is-meet" key={m.id} onClick={() => N.go("Work", { workSection: "schedules" })}>
                            <span className="isl-when">
                              <b>{M.clock(m.start)}</b>
                              <small>{m.start <= now ? "now" : M.span(m.end - m.start)}</small>
                            </span>
                            <span className="isl-row-text">
                              <b>{m.title}</b>
                              <small>{withWho(m) || (m.meet ? "Video call" : "In person")}</small>
                            </span>
                            {m.start <= now ? (
                              <span className="isl-soon">{"until " + M.clock(m.end)}</span>
                            ) : (
                              soon && <span className="isl-soon">{"in " + M.span(m.start - now)}</span>
                            )}
                          </button>
                        );
                      })}
                    </section>
                  )}
                  {(rest.length > 3 || later.length > 0) && (
                    <button type="button" className="isl-more" onClick={() => setMore((m) => !m)} aria-expanded={more}>
                      {more ? "Show less" : [rest.length > 3 ? rest.length - 3 + " more" : "", later.length ? "later today" : ""].filter(Boolean).join(" and ")}
                      <Icon d={more ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} size={12} stroke={2.4} />
                    </button>
                  )}
                </>
              ) : (
                <div className="isl-ups">
                  {updates.map((u, i) => (
                    <button type="button" className={cls("isl-up", !read[u.id] && "is-new")} key={u.id} onClick={() => openUpdate(u)} style={{ "--i": i } as CSSProperties}>
                      {u.person ? (
                        <Avatar name={u.who} color={PEOPLE[u.person]?.tint} size={30} />
                      ) : agentLook(u.who) ? (
                        <ActorFace name={u.who} size={30} />
                      ) : (
                        <span className="isl-up-bot">
                          <Icon d={M.GLYPH.helios} size={14} />
                        </span>
                      )}
                      <span className="isl-up-text">
                        <span>
                          <b>{u.who}</b> {u.text}
                        </span>
                        <small>{now - u.at < 60 * M.MIN ? M.span(now - u.at) + " ago" : M.when(u.at, now)}</small>
                      </span>
                      {!read[u.id] && <i className="isl-up-dot" aria-label="Unread" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {AT_WORK.length > 0 && (
              <button type="button" className="isl-crewline" style={{ "--i": 3 } as CSSProperties} onClick={() => N.go("Agents")}>
                <span className="isl-crew-stack">
                  {AT_WORK.slice(0, 4).map((a) => (
                    <span key={a.id}>{face(a.id, 20)}</span>
                  ))}
                </span>
                <span>
                  {AT_WORK.length} {AT_WORK.length === 1 ? "agent is" : "agents are"} working for you
                </span>
                <Icon d={M.GLYPH.arrow} size={12} stroke={2.2} />
              </button>
            )}
            <form
              className="isl-ask"
              style={{ "--i": 3 } as CSSProperties}
              onSubmit={(e) => {
                e.preventDefault();
                sendAsk();
              }}
            >
              <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask Helios about today" aria-label="Ask Helios about today" />
              <button type="submit" className={ask.trim() ? "is-ready" : undefined} aria-label="Send to Helios" disabled={!ask.trim()}>
                <Icon d="M12 19V5 M5 12l7-7 7 7" size={15} stroke={2.2} />
              </button>
            </form>
            {(notice || tab === "updates") && <footer className="isl-foot" style={{ "--i": 4 } as CSSProperties}>
              {notice ? (
                <span className="isl-notice" key={notice.text}>
                  <span>{notice.text}</span>
                  {notice.undo && (
                    <button
                      type="button"
                      onClick={() => {
                        notice.undo?.();
                        setNotice(null);
                      }}
                    >
                      Undo
                    </button>
                  )}
                </span>
              ) : tab === "updates" ? (
                <span className="isl-foot-note">{unread.length ? unread.length + " unread" : "All read"}</span>
              ) : snoozedNow.length ? (
                <span className="isl-foot-note">
                  {snoozedNow.length} snoozed
                  <button type="button" onClick={unsnoozeAll}>
                    Bring back
                  </button>
                </span>
              ) : (
                <span className="isl-foot-note">Nothing is sent without your yes</span>
              )}
              {tab === "updates" ? (
                <Btn variant="ghost" size="sm" onClick={markAllRead} disabled={!unread.length}>
                  Mark all read
                </Btn>
              ) : (
                <Btn variant="ghost" size="sm" onClick={() => N.go("Activity")}>
                  All activity
                  <Icon d={M.GLYPH.arrow} size={12} stroke={2.2} />
                </Btn>
              )}
            </footer>}
          </section>
        </div>,
        document.querySelector("[data-theme]") || document.body,
      )}
    </div>
  );
}
