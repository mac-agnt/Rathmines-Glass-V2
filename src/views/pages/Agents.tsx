import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import AgentFace from "../../components/AgentFace";
import { Btn, Card, Chip, Drawer, Empty, IconBtn, Menu, PageHead, SearchField, type MenuItem, type Tone } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { AGENT_DEFS, OPS_DEFS } from "../../logic/data";
import "../../styles/agents.css";
import { AgentProgress, AgentWash } from "../../components/agent";
import { calm } from "../../components/agentGaze";
import { InsightList, leadFigure, type InsightRow } from "../../components/insight";
import { AgentLive } from "./agents/AgentLive";
import { TeamSeg, goOrg, openAgentChat, useSendLater } from "./agents/nav";
import { BY_ID, DEPT_BY_ID, EX, tablesOf, tierOf } from "./agents/orgModel";
import { Tool } from "./agents/OrgParts";

type Props = { v: any };
type Dest = { label: string; go: () => void };

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/** "Briefing agent" in a schedule and the agent called "Briefing" are the same owner. */
const norm = (s: unknown) => str(s).trim().toLowerCase().replace(/\s+agent$/, "");
const hhmm = (d: Date) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");

const P = {
  plus: "M12 5v14 M5 12h14",
  x: "M6 6l12 12 M18 6 6 18",
  chev: "m9 6 6 6-6 6",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v5 M12 7.8h.01",
  tune: "M5.5 20v-5.5 M5.5 9.5V4 M12 20v-7.5 M12 7.5V4 M18.5 20v-4 M18.5 11V4 M3 12.5h5 M9.5 5.5h5 M16 14h5",
  retrain: "M20 11a8 8 0 1 0-2.3 5.7 M20 5v6h-6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7.6V12l3 1.8",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z M6 11a6 6 0 0 0 12 0 M12 17v3",
  up: "M12 19V5 M5 12l7-7 7 7",
  clip: "m20.5 11.5-8.2 8.2a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9",
  out: "M7 17 17 7 M8 7h9v9",
  search: "m21 21-4.3-4.3 M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
  org: "M9.5 3.5h5v4h-5z M3.5 16.5h5v4h-5z M15.5 16.5h5v4h-5z M12 7.5v4.5 M6 16.5V12h12v4.5",
  shield: "M12 3 4.5 6v6c0 4.3 3.2 7.8 7.5 9 4.3-1.2 7.5-4.7 7.5-9V6L12 3Z M9 12l2 2 4-4",
  cash: "M15.5 8.2A5 5 0 1 0 15.5 15.8 M6 10.6h7.5 M6 13.4h7.5",
  work: "M5 6.5h2l1.4 1.4L11 5.5 M5 12.5h2l1.4 1.4 2.6-2.4 M5 18.5h2l1.4 1.4 2.6-2.4 M15 6.5h4 M15 12.5h4 M15 18.5h4",
  dot: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  leave: "M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14 M10 16l4-4-4-4 M14 12H4",
};

function Icon({ d, size = 14, w = 2, className }: { d: string; size?: number; w?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* The chip tone for each state matches the status light on the agent's face. */
const TONE: Record<string, Tone> = { working: "info", thinking: "warn", waiting: "accent", complete: "ok", attention: "bad", idle: "neutral" };
const STATE_TEXT: Record<string, string> = {
  working: "Working", thinking: "Thinking", waiting: "Waiting on you", complete: "Up to date", attention: "Needs you", idle: "Idle",
};
const NEEDS = ["waiting", "attention"];
const BUSY = ["working", "thinking"];
const GROUPS = [
  { id: "needs", label: "Needs you", has: (s: string) => NEEDS.includes(s) },
  { id: "busy", label: "Working", has: (s: string) => BUSY.includes(s) },
  { id: "rest", label: "Up to date", has: () => true },
];
/** The lead of a briefing line reads as a problem when it says so. */
const ISSUE = /\b(past|late|overdue|expired|failed|over|stop)\b/i;
const KEY_ICON: Record<string, string> = { cash: P.cash, money: P.cash, work: P.work, tasks: P.work, approvals: P.shield };

/** The org chart's id for a Pulse agent: AGENT_DEFS keeps each face unique. */
const orgIdOf = (a: any): string | undefined => (AGENT_DEFS as any[]).find((d) => d.shape === a?.shape && d.tint === a?.tint)?.id;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** A fresh reply waits behind a typing indicator for a beat, so an answer reads as an answer. */
function useHeld(key: string, len: number, replyLast: boolean) {
  const [held, setHeld] = useState<{ key: string; i: number } | null>(null);
  const seen = useRef({ key: "", len: 0 });
  useEffect(() => {
    const prev = seen.current;
    seen.current = { key, len };
    if (prev.key !== key || len <= prev.len || !replyLast) return;
    setHeld({ key, i: len - 1 });
    const t = window.setTimeout(() => setHeld(null), 850);
    return () => {
      window.clearTimeout(t);
      setHeld(null);
    };
    // replyLast describes the same render as len.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, len]);
  return held && held.key === key ? held.i : -1;
}

const Stack = ({ faces, lg, sm }: { faces: any[]; lg?: boolean; sm?: boolean }) => (
  <span className={cls("ag-stack", lg && "is-lg", sm && "is-sm")} aria-hidden="true">
    {faces.slice(0, 3).map((f, i) => (
      <span key={i}>
        <AgentFace shape={f.shape} state={f.state} tint={f.tint} size={sm ? 15 : lg ? 22 : 18} />
      </span>
    ))}
  </span>
);

/* ── the conversation, laid out: days, grouped runs, a time for every message ─ */

type Item =
  | { t: "day"; label: string; key: string }
  | { t: "ran"; text: string; routine: string; time: string; key: string }
  | { t: "msg"; m: any; i: number; you: boolean; who: string; first: boolean; last: boolean; time: string; key: string };

/** "Today 09:04" → ["Today", "09:04"]; "Just now" → ["Today", now]. */
function splitStamp(text: string): [string, string] {
  const s = text.trim();
  if (/^just now$/i.test(s)) return ["Today", hhmm(new Date())];
  const m = /^(.*?)\s*(\d{1,2}:\d{2})$/.exec(s);
  return m ? [m[1] || "Today", m[2]] : [s, ""];
}
const addMin = (t: string, n: number) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return t;
  const x = (+m[1] * 60 + +m[2] + n) % 1440;
  return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
};

function layout(thread: any[], base: number, seen: Record<string, string>, key: string, agentName: string): Item[] {
  const out: Item[] = [];
  let day = "";
  let clock = "";
  let step = 0;
  thread.forEach((m, i) => {
    if (m.isStamp) {
      const [d, t] = splitStamp(str(m.text));
      if (d !== day) out.push({ t: "day", label: d, key: "d" + i });
      day = d;
      clock = t;
      step = 0;
      return;
    }
    const fresh = i >= base;
    if (fresh && day !== "Today") {
      out.push({ t: "day", label: "Today", key: "dt" + i });
      day = "Today";
    }
    const time = fresh ? seen[key + "#" + i] || hhmm(new Date()) : clock ? addMin(clock, step++) : "";
    if (m.isRoutine) {
      out.push({ t: "ran", text: str(m.text), routine: str(m.routine), time, key: "r" + i });
      return;
    }
    if (!m.isBubble) return;
    const you = m.alignItems === "flex-end";
    out.push({ t: "msg", m, i, you, who: you ? "you" : str(m.sender) || agentName, first: true, last: true, time, key: "m" + i });
  });
  out.forEach((it, k) => {
    if (it.t !== "msg") return;
    const prev = out[k - 1];
    const next = out[k + 1];
    it.first = !(prev && prev.t === "msg" && prev.who === it.who);
    it.last = !(next && next.t === "msg" && next.who === it.who);
  });
  return out;
}

/* Agents › Team. The whole team at a glance, then a two-pane workspace: every
   agent on the left, grouped by whether it needs you, and the conversation with
   the selected one. Its details (routine, runs, skills, gates) sit beside it when
   there is room, or open as a sheet. */
export default function Agents({ v }: Props) {
  const agent = v.agent || {};
  const rows = list(v.agentList);
  const thread = list(v.agentThread);
  const isGroup = !!agent.isGroup;
  // A group's name is edited in place, so it can't be part of what identifies the conversation.
  const key = [isGroup ? "g" : "s:" + str(agent.name), str(agent.shape), str(agent.tint), str(agent.role)].join("|");

  // Drop a file on the conversation: the ball opens up to take it, the bar fills, and it says it has it.
  const [drop, setDrop] = useState<{ phase: "over" | "up" | "done"; name: string; pct: number } | null>(null);
  const dropTimer = useRef(0);
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".ag-chat");
    if (!el || isGroup) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setDrop((d) => (d && d.phase !== "over" ? d : { phase: "over", name: "", pct: 0 }));
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDrop((d) => (d && d.phase === "over" ? null : d));
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      const name = e.dataTransfer?.files?.[0]?.name || "the file";
      let pct = 0;
      window.clearInterval(dropTimer.current);
      setDrop({ phase: "up", name, pct: 0 });
      dropTimer.current = window.setInterval(() => {
        pct = Math.min(1, pct + 0.06 + Math.random() * 0.09);
        if (pct < 1) return setDrop({ phase: "up", name, pct });
        window.clearInterval(dropTimer.current);
        setDrop({ phase: "done", name, pct: 1 });
        dropTimer.current = window.setTimeout(() => setDrop(null), 2800);
      }, 140);
    };
    el.addEventListener("dragenter", enter);
    el.addEventListener("dragover", over);
    el.addEventListener("dragleave", leave);
    el.addEventListener("drop", onDrop);
    return () => {
      el.removeEventListener("dragenter", enter);
      el.removeEventListener("dragover", over);
      el.removeEventListener("dragleave", leave);
      el.removeEventListener("drop", onDrop);
      window.clearInterval(dropTimer.current);
      window.clearTimeout(dropTimer.current);
      setDrop(null);
    };
  }, [key, isGroup]);

  const [gridRef, gridW] = useWidth<HTMLDivElement>();
  const wide = gridW >= 1080;
  const [infoPref, setInfoPref] = usePersist<boolean>("agents.details", true);
  const [sheet, setSheet] = useState(false);
  const showInfo = wide && infoPref;
  const toggleInfo = () => (wide ? setInfoPref(!infoPref) : setSheet(true));
  // Slimmed, the column shows its strip from the top, wherever it had been scrolled to.
  const sideBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!infoPref && sideBox.current) sideBox.current.scrollTop = 0;
  }, [infoPref]);
  useEffect(() => {
    if (wide) setSheet(false);
  }, [wide]);
  const [, setOrgFocus] = usePersist<string>("org.focus", "");

  const sendLater = useSendLater(str(v.agentDraft), v.setAgentDraft, v.sendAgent);

  // Rail destinations: a briefing line about Work or Approvals opens where it lives.
  const rail = [...list(v.side?.top), ...list(v.side?.dash)];
  const approvals = rail.find((it) => it.key === "Approvals");
  const routeFor = (k: string): Dest | null => {
    const want = k.trim().toLowerCase();
    for (const it of rail) {
      if (str(it.label).toLowerCase() === want) return { label: str(it.label), go: it.go };
      for (const c of list(it.children)) if (str(c.label).toLowerCase() === want) return { label: str(c.label), go: c.go };
    }
    return null;
  };

  // The strip shows the whole team even while the list is filtered by a search.
  const everyone = useRef<any[]>(rows);
  if (!v.agentQueryOn) everyone.current = rows;
  const team = everyone.current;

  const selected =
    rows.find((a) => str(a.rowStyle).includes("surface-strong")) ||
    rows.find((a) => a.name === agent.name && a.shape === agent.shape && a.tint === agent.tint);
  const state = str(agent.state) || "idle";
  const tone = TONE[state] || "neutral";
  const status = sentence(str(agent.statusLabel) || STATE_TEXT[state] || "");

  const ran = str(thread.find((m) => m.isRoutine)?.routine);
  const schedules = list(v.schedules);
  const routine = schedules.find((s) => norm(s.owner) === norm(agent.name)) || (ran ? schedules.find((s) => norm(s.name) === norm(ran)) : undefined);
  const routineName = str(routine?.name) || ran;
  const members: any[] = [];
  for (const m of thread) {
    if (m.sender && !members.some((x) => x.name === m.sender)) members.push({ name: m.sender, shape: m.senderShape, tint: m.senderTint, state: m.senderState });
  }

  const installed = Number(/(\d+)\s+installed/i.exec(str(v.agentListHint))?.[1]) || team.length;
  const working = team.filter((a) => BUSY.includes(a.state)).length;
  const waiting = team.filter((a) => NEEDS.includes(a.state)).length;
  const idle = team.length - working - waiting;
  const onSchedule = schedules.filter((s) => str(s.trackBg).includes("accent")).length;
  const meta = v.agentQueryOn
    ? `${rows.length} of ${installed} agents match “${str(v.agentQuery).trim()}”`
    : [`${installed} agents`, onSchedule ? `${onSchedule} routines on schedule` : ""].filter(Boolean).join(" · ");

  const grouped = GROUPS.map((g) => ({ ...g, items: [] as any[] }));
  for (const a of rows) grouped.find((g) => g.has(str(a.state)))!.items.push(a);
  let n = 0;

  const needsYou = NEEDS.includes(state);
  const sugs = [
    needsYou ? "What do you need from me?" : "What needs my yes?",
    routineName ? `Run ${routineName.toLowerCase()} now` : "Summarise what you found",
    isGroup ? "Who is doing what?" : "What will you do next?",
  ];

  // Times: seeded messages count on from their stamp; anything sent this session keeps the time it arrived.
  const [bases, setBases] = usePersist<Record<string, number>>("agents.base", {});
  const [seen, setSeen] = usePersist<Record<string, string>>("agents.seen", {});
  const base = bases[key] ?? thread.length;
  useEffect(() => {
    if (bases[key] === undefined) setBases((b) => ({ ...b, [key]: thread.length }));
    const missing: number[] = [];
    for (let i = base; i < thread.length; i++) if (!seen[key + "#" + i]) missing.push(i);
    if (missing.length) {
      const now = hhmm(new Date());
      setSeen((s) => {
        const next = { ...s };
        missing.forEach((i) => (next[key + "#" + i] = now));
        return next;
      });
    }
    // bases and seen are read for this key only; writing them must not loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, thread.length]);
  const items = layout(thread, base, seen, key, str(agent.name));

  const last = thread[thread.length - 1];
  const held = useHeld(key, thread.length, !!last?.isBubble && last.alignItems !== "flex-end");
  const opened = useRef({ key: "", len: 0 });
  if (opened.current.key !== key) opened.current = { key, len: thread.length };

  const scroller = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef("");
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (scrolledFor.current !== key) {
      scrolledFor.current = key;
      el.scrollTop = el.scrollHeight;
    } else el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [key, thread.length, held]);

  // Keep the selected agent in view in the list, wherever its group sits.
  const listBox = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = listBox.current;
    const on = box?.querySelector<HTMLElement>(".ag-row.is-on");
    if (!box || !on) return;
    const top = on.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + on.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 2 + on.offsetHeight / 2);
  }, [key]);

  // The mic state only shows in the logic's ready-made button style.
  const listening = !v.agentHasDraft && str(v.agentPrimaryStyle).includes("accent-soft");

  const orgId = orgIdOf(agent);
  const showInOrg = () => {
    if (orgId) setOrgFocus(orgId);
    setSheet(false);
    goOrg(v);
  };
  const tune = () => {
    setSheet(false);
    v.openBuilderForAgent();
  };
  const retrain = () => {
    setSheet(false);
    v.openBuilderForAgent();
    v.retrain();
  };
  const actions: MenuItem[] = [
    { label: "Tune agent", icon: <Icon d={P.tune} size={14} w={1.8} />, kbd: "T", onSelect: tune },
    { label: "Retrain from the ontology", icon: <Icon d={P.retrain} size={13} />, kbd: "R", onSelect: retrain },
    { label: showInfo ? "Hide details" : "Show details", icon: <Icon d={P.info} size={14} w={1.8} />, kbd: "I", onSelect: toggleInfo },
    { label: "Show in org chart", icon: <Icon d={P.org} size={14} w={1.8} />, kbd: "O", onSelect: showInOrg },
    "divider",
    { label: "New agent", icon: <Icon d={P.plus} />, kbd: "N", onSelect: v.openBuilder },
  ];

  const details = (asSheet: boolean) => (
    <AgentDetails
      v={v}
      agent={agent}
      status={status}
      tone={tone}
      when={str(selected?.when)}
      routine={routine}
      routineName={routineName}
      members={members}
      orgId={orgId}
      sheet={asSheet}
      slim={!asSheet && !infoPref}
      onToggle={toggleInfo}
      onTune={tune}
      onRetrain={retrain}
      onOrg={showInOrg}
    />
  );

  return (
    <div className="ui-page is-wide ag">
      <PageHead
        title="Agents"
        sub={meta}
        actions={
          <>
            {approvals && (
              <Btn variant="secondary" icon={<Icon d={str(approvals.d) || P.out} size={15} w={1.7} />} onClick={approvals.go}>
                {approvals.label}
                {approvals.count && <span className="ag-count">{approvals.count}</span>}
              </Btn>
            )}
            <Btn variant="solid" icon={<Icon d={P.plus} />} onClick={v.openBuilder}>
              New agent
            </Btn>
          </>
        }
      >
        <TeamSeg v={v} value="team" />
        <div className="ag-strip" role="group" aria-label="Your agents at a glance">
          <div className="ag-strip-orbs">
            {team.map((a, i) => {
              const on = a === selected || (a.name === agent.name && a.shape === agent.shape && a.tint === agent.tint);
              return (
                <button
                  key={str(a.name) + "|" + str(a.shape) + "|" + i}
                  type="button"
                  className={cls("ag-orb", on && "is-on", BUSY.includes(a.state) && "is-busy", NEEDS.includes(a.state) && "is-needs")}
                  onClick={a.open}
                  aria-label={`${a.name}, ${STATE_TEXT[a.state] || a.state}`}
                  aria-current={on ? "true" : undefined}
                  style={{ "--i": i } as CSSProperties}
                >
                  <span className="ag-orb-well">{a.isGroup ? <Stack faces={list(a.stack)} sm /> : <AgentFace shape={a.shape} state={a.state} tint={a.tint} size={26} />}</span>
                  <span className="ag-orb-tip" aria-hidden="true">
                    <b>{a.name}</b>
                    {STATE_TEXT[a.state] || ""}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="ag-strip-rule" aria-hidden="true" />
          <div className="ag-strip-stats">
            <span>
              <i className="is-busy" />
              <b>{working}</b> working
            </span>
            <span>
              <i className="is-needs" />
              <b>{waiting}</b> waiting on you
            </span>
            <span>
              <i className="is-idle" />
              <b>{idle}</b> idle
            </span>
          </div>
          <Btn size="sm" variant="ghost" className="ag-strip-org" icon={<Icon d={P.org} size={14} w={1.8} />} onClick={() => goOrg(v)}>
            <span className="ag-strip-org-t">Org chart</span>
            <Icon d={P.chev} size={11} w={2.4} />
          </Btn>
        </div>
      </PageHead>

      <div ref={gridRef} className={cls("ag-grid", wide && "has-info", wide && !infoPref && "is-slim")}>
        <Card className="ag-list" pad={false} style={{ "--i": 0 } as CSSProperties}>
          <div className="ag-list-top">
            <div className="ag-search">
              <SearchField
                value={str(v.agentQuery)}
                onChange={(s) => v.setAgentQuery({ target: { value: s } })}
                placeholder="Search agents"
                onKeyDown={(e) => {
                  if (e.key === "Escape" && v.agentQueryOn) {
                    e.stopPropagation();
                    v.clearAgentQuery();
                  }
                }}
              />
              {v.agentQueryOn && (
                <button type="button" className="ag-search-x" onClick={v.clearAgentQuery} aria-label="Clear search">
                  <Icon d={P.x} size={9} w={3} />
                </button>
              )}
            </div>
          </div>
          <div className="ag-list-scroll" ref={listBox}>
            {grouped
              .filter((g) => g.items.length > 0)
              .map((g) => (
                <div key={g.id} className="ag-group" role="group" aria-label={g.label}>
                  <div className="ag-group-label">
                    {g.label}
                    <b>{g.items.length}</b>
                  </div>
                  {g.items.map((a) => {
                    const on = a === selected;
                    const busy = BUSY.includes(a.state);
                    const i = n++;
                    return (
                      <button
                        key={str(a.name) + "|" + str(a.shape) + "|" + rows.indexOf(a)}
                        type="button"
                        className={cls("ag-row", on && "is-on", a.unread && "is-unread")}
                        aria-current={on ? "true" : undefined}
                        onClick={a.open}
                        style={{ "--i": i } as CSSProperties}
                      >
                        <span className="ag-row-well">{a.isGroup ? <Stack faces={list(a.stack)} /> : <AgentFace shape={a.shape} state={a.state} tint={a.tint} size={34} />}</span>
                        <span className="ag-row-main">
                          <span className="ag-row-top">
                            <b>{a.name}</b>
                            <time>{a.when}</time>
                          </span>
                          <span className="ag-row-sub">
                            <span>{a.preview}</span>
                            {a.unread ? (
                              <i className="ag-unread">
                                <span className="ag-sr">Unread</span>
                              </i>
                            ) : busy ? (
                              <span className={cls("ag-wave", a.state === "thinking" && "is-think")} title={STATE_TEXT[a.state]}>
                                <i />
                                <i />
                                <i />
                                <span className="ag-sr">{STATE_TEXT[a.state]}</span>
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            {v.agentListEmpty && (
              <Empty
                icon={<Icon d={P.search} size={16} />}
                title="No agent matches that search"
                sub="Try a name, or part of what the agent does."
                action={
                  <Btn size="sm" onClick={v.clearAgentQuery}>
                    Clear search
                  </Btn>
                }
              />
            )}
          </div>
        </Card>

        <Card className="ag-chat" pad={false} style={{ "--i": 1 } as CSSProperties}>
          <header className="ag-chat-head">
            <span className="ag-chat-face">{isGroup ? <Stack faces={list(v.groupMembers)} lg /> : <AgentFace look="hero" react={drop && drop.phase !== "done" ? "upload" : undefined} shape={agent.shape} state={drop?.phase === "done" ? "complete" : agent.state} tint={agent.tint} size={52} />}</span>
            <div className="ag-chat-who">
              <div className="ag-chat-line">
                {isGroup ? (
                  <input
                    className="ag-name"
                    value={str(v.groupName)}
                    onChange={v.setGroupName}
                    placeholder="Name this group"
                    aria-label="Group name"
                    size={Math.max(12, str(v.groupName).length + 2)}
                  />
                ) : (
                  <button type="button" className="ag-name" onClick={tune} title={"Tune " + str(agent.name)}>
                    <span>{agent.name}</span>
                    <Icon d={P.chev} size={12} w={2.4} />
                  </button>
                )}
                <Chip tone={tone} dot>
                  {status}
                </Chip>
              </div>
              <div className="ag-chat-role">
                {orgId && BY_ID[orgId]?.dept && <span className="ag-chat-team">{DEPT_BY_ID[BY_ID[orgId].dept!].name}</span>}
                <span>{agent.role}</span>
              </div>
            </div>
            <div className="ag-chat-tools">
              <IconBtn label={showInfo ? "Hide details" : "Agent details"} className={showInfo ? "is-on" : undefined} onClick={toggleInfo}>
                <Icon d={P.info} size={15} w={1.8} />
              </IconBtn>
              <Menu
                label="Agent actions"
                align="end"
                items={actions}
                trigger={(open, toggle) => (
                  <IconBtn label="Agent actions" onClick={toggle} aria-expanded={open} aria-haspopup="menu">
                    <Icon d={P.more} size={16} w={3} />
                  </IconBtn>
                )}
              />
            </div>
          </header>
          {!isGroup && drop && (
            <AgentWash as="section" state="complete" strong className="ag-live is-held is-done is-drop" aria-live="polite">
              {drop.phase === "up" ? (
                <AgentProgress value={drop.pct} label={"Taking in " + drop.name} />
              ) : (
                <p className="ag-live-line">
                  {drop.phase === "done" && <Icon d="m5 12.5 4.5 4.5L19 7.5" size={15} w={2.4} />}
                  {drop.phase === "done" ? str(agent.name) + " has " + drop.name : "Drop it here to hand it to " + str(agent.name)}
                </p>
              )}
            </AgentWash>
          )}
          {!isGroup && !drop && (
            <AgentLive
              state={str(agent.state)}
              orgId={orgId}
              name={str(agent.name)}
              onAsk={sendLater}
              onPick={(id) => {
                if (openAgentChat(v, id)) return;
                setOrgFocus(id);
                goOrg(v);
              }}
            />
          )}

          <div className="ag-thread" ref={scroller}>
            <div className="ag-thread-in" key={key}>
              {items.map((it) => {
                if (it.t === "day")
                  return (
                    <div key={it.key} className="ag-day">
                      <span>{it.label}</span>
                    </div>
                  );
                if (it.t === "ran")
                  return (
                    <div key={it.key} className="ag-ran">
                      <Icon d={P.clock} size={13} w={1.9} />
                      {it.text}
                      <b>{it.routine}</b>
                      {it.time && <time>{it.time}</time>}
                    </div>
                  );
                const { m, i, you } = it;
                const stagger = i < opened.current.len ? Math.min(i, 12) : 0;
                const face = isGroup ? { shape: m.senderShape, tint: m.senderTint, state: m.senderState } : { shape: agent.shape, tint: agent.tint, state: agent.state };
                const side = !you && (
                  <span className="ag-line-face" aria-hidden="true">
                    {it.last && <AgentFace shape={face.shape} state={face.state} tint={face.tint} size={24} />}
                  </span>
                );
                if (i === held)
                  return (
                    <div key={"typing" + i} className="ag-line is-agent is-first is-last">
                      {side}
                      <div className="ag-line-body">
                        <span className="ag-typing2" role="status">
                          <i />
                          <i />
                          <i />
                          <span className="ag-sr">{str(agent.name)} is typing</span>
                        </span>
                      </div>
                    </div>
                  );
                const lines = list(m.lines);
                return (
                  <div
                    key={it.key}
                    className={cls("ag-line", you ? "is-you" : "is-agent", it.first && "is-first", it.last && "is-last", lines.length > 0 && "has-card")}
                    style={{ "--i": stagger } as CSSProperties}
                  >
                    {side}
                    <div className="ag-line-body">
                      {isGroup && !you && it.first && <span className="ag-sender">{it.who}</span>}
                      <div className="ag-line-row">
                        <div className="ag-bub">{m.text}</div>
                        {it.time && <time className="ag-time">{it.time}</time>}
                      </div>
                      {lines.length > 0 && <LineCard lines={lines} routeFor={routeFor} ask={sendLater} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ag-dock">
            <div className={cls("ag-box", listening && "is-listening")}>
              <input
                value={str(v.agentDraft)}
                onChange={v.setAgentDraft}
                onKeyDown={v.onAgentKey}
                placeholder={listening ? "Listening…" : str(v.agentPlaceholder)}
                aria-label={str(v.agentPlaceholder) || "Message"}
              />
              <div className="ag-box-bar">
                <Menu
                  label="Add to the conversation"
                  items={[
                    { label: "Attach a record", icon: <Icon d={P.clip} size={14} w={1.8} />, onSelect: v.miniAttach },
                    { label: "New agent", icon: <Icon d={P.plus} />, onSelect: v.openBuilder },
                  ]}
                  trigger={(open, toggle) => (
                    <IconBtn label="Attach or create" onClick={toggle} aria-expanded={open} aria-haspopup="menu">
                      <Icon d={P.plus} size={15} />
                    </IconBtn>
                  )}
                />
                <div className={cls("ag-box-sugs", v.agentHasDraft && "is-hidden")} role="group" aria-label="Suggested messages" aria-hidden={v.agentHasDraft ? "true" : undefined}>
                  {sugs.map((s, i) => (
                    <button key={key + s} type="button" className="ag-ask" style={{ "--i": i } as CSSProperties} onClick={() => sendLater(s)} tabIndex={v.agentHasDraft ? -1 : undefined}>
                      {s}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={cls("ag-send", v.agentHasDraft ? "is-ready" : listening && "is-on")}
                  onClick={v.agentPrimary}
                  aria-label={str(v.agentPrimaryTitle) || "Send"}
                  title={v.agentPrimaryTitle}
                >
                  <Icon className="is-mic" d={P.mic} size={16} w={1.8} />
                  <Icon className="is-up" d={P.up} size={16} w={2.2} />
                </button>
              </div>
            </div>
          </div>
        </Card>

        {/* The details column folds the way the side rail does: it slims to a strip of icons and opens back out. */}
        {wide && (
          <div ref={sideBox} className={cls("ag-side", !infoPref && "is-slim")}>
            {details(false)}
          </div>
        )}
      </div>

      <Drawer open={sheet && !wide} onClose={() => setSheet(false)} title={str(agent.name)} sub={status} width={420}>
        {details(true)}
      </Drawer>
    </div>
  );
}

/* A structured answer: one row per thing, its figure pulled out on the right (red when it is the
   problem), and one action. A line that opens with a number gives up that number as the figure. */
function LineCard({ lines, routeFor, ask }: { lines: any[]; routeFor: (k: string) => Dest | null; ask: (q: string) => void }) {
  const rows: InsightRow[] = lines.map((l) => {
    const k = str(l.k);
    const [lead, ...rest] = str(l.v).split(" · ");
    const dest = routeFor(k);
    const fig = leadFigure(lead);
    return {
      title: k,
      note: (fig ? rest : [lead].concat(rest)).join(" · ") || undefined,
      figure: fig ? fig.figure.text : undefined,
      unit: fig ? fig.rest : undefined,
      tone: ISSUE.test(lead) ? "bad" : "plain",
      icon: <Icon d={KEY_ICON[k.toLowerCase()] || P.dot} size={15} w={1.8} />,
      action: dest ? (
        <Btn size="sm" variant="ghost" onClick={dest.go} aria-label={"Open " + dest.label}>
          Open
          <Icon d={P.out} size={11} w={2.2} />
        </Btn>
      ) : (
        <Btn size="sm" variant="ghost" onClick={() => ask("More on " + k.toLowerCase())} aria-label={"Ask about " + k}>
          Ask
        </Btn>
      ),
    };
  });
  return <InsightList rows={rows} className="ag-insight" />;
}

type Run = { when: string; took: string; result: string; what: string; error: string; flow: string };

/* The details column: who it is, its routine, what it ran, what it can use and where it must stop. */
/** A details section that folds: press its heading to open or close it. */
function Fold({ title, meta, open, onToggle, style, children }: { title: string; meta?: string; open: boolean; onToggle: () => void; style?: CSSProperties; children?: ReactNode }) {
  return (
    <section className={cls("ui-card ag-fold", open && "is-open")} style={style}>
      <button type="button" className="ag-fold-head" onClick={onToggle} aria-expanded={open}>
        <span>
          <b>{title}</b>
          {open && meta && <small>{meta}</small>}
        </span>
        <Icon d="m6 9 6 6 6-6" size={14} w={2.2} className="ag-fold-chev" />
      </button>
      {/* Always there, so it can slide open and shut; closed, it is hidden from the keyboard too. */}
      <div className="ag-fold-body">
        <div className="ag-fold-in">
          <div className="ag-fold-pad">{children}</div>
        </div>
      </div>
    </section>
  );
}

function AgentDetails({ v, agent, status, tone, when, routine, routineName, members, orgId, sheet, slim, onToggle, onTune, onRetrain, onOrg }: {
  v: any;
  agent: any;
  status: string;
  tone: Tone;
  when: string;
  routine: any;
  routineName: string;
  members: any[];
  orgId?: string;
  sheet: boolean;
  /** The column is folded down to its strip of icons. */
  slim: boolean;
  onToggle: () => void;
  onTune: () => void;
  onRetrain: () => void;
  onOrg: () => void;
}) {
  const on = !!routine && str(routine.trackBg).includes("accent");
  const node = orgId ? BY_ID[orgId] : undefined;
  const dept = node?.dept ? DEPT_BY_ID[node.dept] : undefined;
  const ops = (OPS_DEFS as any[]).filter((o) => norm(o.owner) === norm(agent.name) || (routineName && norm(o.name) === norm(routineName)));
  const runs: Run[] = ops
    .flatMap((o) => list(o.runs).slice(0, 2).map((r: any[]) => ({ when: str(r[0]), took: str(r[1]), result: str(r[2]), what: str(r[3]), error: str(r[5]), flow: str(o.name) })))
    .slice(0, 4);
  const flow = routineName ? list(v._unusedWorkflows).find((w) => norm(w.name) === norm(routineName)) : undefined;
  const stops = ops.flatMap((o) =>
    list(o.steps)
      .filter((s: any[]) => s[2] === "gate" || s[2] === "external")
      .map((s: any[]) => ({ kind: s[2] as string, text: str(s[1]), flow: str(o.name) })),
  );
  const effects = list(flow?.actions).map((a) => ({
    label: str(a.label),
    kind: str(a.style).includes("bad-soft") ? "external" : str(a.style).includes("warn-soft") ? "write" : "read",
  }));
  const tables = orgId ? tablesOf(orgId) : [];
  let i = 0;

  // Each section folds. Routine starts open; which ones are open is remembered.
  const [folds, setFolds] = usePersist<Record<string, boolean>>("agents.folds", { Routine: true });
  const fold = (t: string) => ({ open: !!folds[t], onToggle: () => setFolds({ ...folds, [t]: !folds[t] }) });
  // The same sections, as the strip's icons. Pressing one opens the column on that section.
  const sections = [
    { title: "Routine", d: P.clock, show: true },
    { title: "Recent runs", d: "M4 12h4l2.5-6 3.5 12 2.5-6H20", show: runs.length > 0 || !!flow },
    { title: "Skills", d: "M12 3.5l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8Z", show: !!node },
    { title: "Permissions and gates", d: P.shield, show: !!node?.gate || stops.length > 0 || effects.length > 0 || tables.length > 0 },
    { title: "Members", d: P.org, show: members.length > 0 },
  ].filter((x) => x.show);
  const openOn = (title: string) => {
    setFolds({ ...folds, [title]: true });
    onToggle();
  };

  return (
    <>
    {!sheet && (
      <div className="ag-slim" aria-hidden={!slim}>
        <IconBtn label="Show details" onClick={onToggle}>
          <Icon d="m15 6-6 6 6 6" size={14} w={2.2} />
        </IconBtn>
        <span className="ag-slim-face" title={str(agent.name)}>
          {agent.isGroup ? <Stack faces={members.length ? members : list(v.groupMembers)} /> : <AgentFace shape={agent.shape} state={agent.state} tint={agent.tint} size={32} />}
        </span>
        <i className="ag-slim-rule" aria-hidden="true" />
        {sections.map((x, k) => (
          <IconBtn key={x.title} label={x.title} className="ag-slim-btn" style={{ "--k": k } as CSSProperties} onClick={() => openOn(x.title)}>
            <Icon d={x.d} size={15} w={1.8} />
          </IconBtn>
        ))}
      </div>
    )}
    <div className={cls("ag-details", sheet && "is-sheet")}>
      <Card className="ag-who" style={{ "--i": i++ } as CSSProperties}>
        {/* Folding the column is part of its first card, so the column starts level with the conversation. */}
        {!sheet && (
          <IconBtn label="Hide details" className="ag-side-hide" onClick={onToggle}>
            <Icon d="m9 6 6 6-6 6" size={14} w={2.2} />
          </IconBtn>
        )}
        <div className="ag-who-top">
          <span className="ag-who-well">{agent.isGroup ? <Stack faces={members.length ? members : list(v.groupMembers)} lg /> : <AgentFace look="hero" shape={agent.shape} state={agent.state} tint={agent.tint} size={48} />}</span>
          <div>
            <b>{agent.name}</b>
            <Chip tone={tone} dot>
              {status}
            </Chip>
          </div>
        </div>
        <p>{agent.role}</p>
        <dl className="ag-facts">
          {when && (
            <div>
              <dt>Last active</dt>
              <dd>{when}</dd>
            </div>
          )}
          {node && (
            <div>
              <dt>Team</dt>
              <dd>{dept ? dept.name : "Orchestration layer"}</dd>
            </div>
          )}
          {node && (
            <div>
              <dt>Role in the team</dt>
              <dd>{tierOf(node)}</dd>
            </div>
          )}
        </dl>
        {node && (
          <Btn size="sm" variant="ghost" className="ag-who-org" icon={<Icon d={P.org} size={14} w={1.8} />} onClick={onOrg}>
            Show in org chart
          </Btn>
        )}
      </Card>

      <Fold title="Routine" {...fold("Routine")} style={{ "--i": i++ } as CSSProperties}>
        {routine ? (
          <div className={cls("ag-routine", !on && "is-off")}>
            <div className="ag-routine-top">
              <div>
                <b>{routine.name}</b>
                <small>{routine.cadence}</small>
              </div>
              <button type="button" role="switch" aria-checked={on} aria-label={"Run " + str(routine.name) + " on schedule"} className="ag-switch" onClick={routine.toggle} />
            </div>
            <div className="ag-routine-next">
              <span>Next run</span>
              <b>{routine.next}</b>
            </div>
          </div>
        ) : (
          <p className="ag-muted">No scheduled routine. Message it when you need it.</p>
        )}
      </Fold>

      {(runs.length > 0 || flow) && (
        <Fold title="Recent runs" {...fold("Recent runs")} meta={flow ? str(flow.runSummary) + " in the last 14" : undefined} style={{ "--i": i++ } as CSSProperties}>
          {flow && (
            <div className="ag-strip-runs" aria-label={`Last 14 runs: ${str(flow.runSummary)}`}>
              {list(flow.runs).map((r, k) => (
                <i key={k} className={"is-" + str(r.label)} style={{ "--i": k } as CSSProperties} />
              ))}
            </div>
          )}
          {runs.length > 0 ? (
            <div className="ag-runs">
              {runs.map((r, k) => (
                <div key={k} className="ag-run">
                  <i className={"is-" + r.result} />
                  <span className="ag-run-main">
                    <b>{r.when}</b>
                    <small>
                      {ops.length > 1 ? r.flow + " · " : ""}
                      {r.what} · {r.took}
                    </small>
                    {r.error && <em>{r.error}</em>}
                  </span>
                  <Chip tone={r.result === "ok" ? "ok" : r.result === "partial" ? "warn" : "bad"}>{r.result === "ok" ? "OK" : sentence(r.result)}</Chip>
                </div>
              ))}
            </div>
          ) : (
            flow && (
              <p className="ag-run-last">
                Last run {str(flow.lastRun)} · <span className={/partial|warn/.test(str(flow.result)) ? "is-warn" : /fail|invalid|dead/.test(str(flow.result)) ? "is-bad" : undefined}>{str(flow.result)}</span>
              </p>
            )
          )}
        </Fold>
      )}

      {node && (
        <Fold title="Skills" {...fold("Skills")} meta={EX[node.id] ? "What it handles and the tools it uses" : undefined} style={{ "--i": i++ } as CSSProperties}>
          {EX[node.id] && (
            <ul className="ag-handles">
              {EX[node.id].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <div className="ag-tools">
            {node.tools.map((t) => (
              <Tool key={t} name={t} />
            ))}
          </div>
        </Fold>
      )}

      {(node?.gate || stops.length > 0 || effects.length > 0 || tables.length > 0) && (
        <Fold title="Permissions and gates" {...fold("Permissions and gates")} style={{ "--i": i++ } as CSSProperties}>
          {node?.gate && (
            <div className="ag-gate" role="note">
              <Icon d={P.shield} size={16} w={1.8} />
              <div>
                <b>Human check</b>
                <p>{node.gate}</p>
              </div>
            </div>
          )}
          {stops.length > 0 && (
            <ul className="ag-stops">
              {stops.map((s, k) => (
                <li key={k}>
                  <Icon d={s.kind === "gate" ? P.shield : P.leave} size={14} w={1.8} />
                  <span>
                    {s.kind === "gate" ? "Waits for a person: " : "Leaves Pulse: "}
                    <b>{s.text}</b>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {effects.length > 0 && (
            <div className="ag-effects">
              {effects.map((e) => (
                <Chip key={e.label} tone={e.kind === "external" ? "bad" : e.kind === "write" ? "warn" : "neutral"}>
                  {e.label} · {e.kind}
                </Chip>
              ))}
            </div>
          )}
          {tables.length > 0 && (
            <div className="ag-reads">
              <small>Reads and writes</small>
              <div className="ag-tools">
                {tables.map((t) => (
                  <span key={t.dept.id + t.name} className="oc-tool is-table">
                    <i style={{ background: t.dept.color }} />
                    {t.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Fold>
      )}

      {members.length > 0 && (
        <Fold title="Members" {...fold("Members")} style={{ "--i": i++ } as CSSProperties}>
          {members.map((m) => (
            <div key={m.name} className="ag-member">
              <AgentFace shape={m.shape} state={m.state} tint={m.tint} size={28} />
              <span>
                <b>{m.name}</b>
                <small>{STATE_TEXT[m.state] || ""}</small>
              </span>
            </div>
          ))}
        </Fold>
      )}

      <div className="ag-info-actions">
        <Btn variant="secondary" icon={<Icon d={P.tune} size={14} w={1.8} />} onClick={onTune}>
          Tune agent
        </Btn>
        <Btn variant="ghost" icon={<Icon d={P.retrain} size={13} />} onClick={onRetrain}>
          Retrain from the ontology
        </Btn>
      </div>
    </div>
    </>
  );
}
