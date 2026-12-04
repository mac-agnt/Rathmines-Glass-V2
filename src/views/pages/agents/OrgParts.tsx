import type { CSSProperties, FocusEventHandler, PointerEventHandler } from "react";
import AgentFace from "../../../components/AgentFace";
import { Chip } from "../../../components/ui";
import "../../../styles/orgchart.css";
import { ALL, DEPTS, ORCH, STATUS, colorOf, faceState, leadOf, realOf, sourceOf, subsOf, type Dept, type OrgAgent, type Status } from "./orgModel";

/* The pieces the org chart is built from: the face every agent wears, the orchestrator
   card and the team panels. Faces lead; the words stay short so every agent fits on screen.
   State arrives through NodeApi. */

export const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const vars = (o: Record<string, string | number>) => o as CSSProperties;

export type Line = { text: string; key: string; cls: string };
export type NodeApi = {
  /** State classes for a node: is-dim, is-hl, is-sel, is-busy, is-done. */
  cls: (id: string) => string;
  bind: (id: string) => {
    onPointerEnter: PointerEventHandler;
    onPointerLeave: PointerEventHandler;
    onFocus: FocusEventHandler;
    onBlur: FocusEventHandler;
  };
  open: (id: string, team?: boolean) => void;
  message: (id: string) => void;
  line: (a: OrgAgent) => Line;
  busy: string | null;
};

export function Icon({ d, size = 14, w = 2, className }: { d: string; size?: number; w?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export const IC = {
  chat: "M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4-.8L3 21l1.9-4.9A8.3 8.3 0 0 1 4 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z",
  chev: "m9 6 6 6-6 6",
  shield: "M12 3 4.5 6v6c0 4.3 3.2 7.8 7.5 9 4.3-1.2 7.5-4.7 7.5-9V6L12 3Z M9 12l2 2 4-4",
};

/** An agent's face on a soft halo of its team colour. The face's status light takes the status token.
    `hero` is for the one agent in focus (Helios, the inspector): the white ball instead of the team colour. */
export function Well({ a, size, face, busy, wellId, hero }: { a: OrgAgent; size: number; face: number; busy?: boolean; wellId?: string; hero?: boolean }) {
  return (
    <span className="oc-well" data-st={a.status} data-well={wellId} style={{ width: size, height: size }}>
      <AgentFace look={hero ? "hero" : "flat"} shape={a.shape} tint={a.tint} state={faceState(a.status, busy)} size={face} />
    </span>
  );
}

/** What the agent is doing. A new line fades in; working lines carry a slow sheen. */
export function Act({ l, className }: { l: Line; className?: string }) {
  return (
    <span key={l.key} className={cls("oc-act", l.cls, className)}>
      {l.text}
    </span>
  );
}

export function StatusChip({ s }: { s: Status }) {
  return (
    <Chip tone={s === "live" ? "ok" : s === "approval" ? "warn" : "neutral"} dot className={s === "planned" ? "oc-chip-planned" : undefined}>
      {STATUS[s]}
    </Chip>
  );
}

/** A tool as a text chip; sources Pulse already syncs carry their badge. */
export function Tool({ name }: { name: string }) {
  const s = sourceOf(name);
  return (
    <span className={cls("oc-tool", s && "has-src")} style={s ? vars({ "--st": s.tint }) : undefined}>
      {s && <em>{s.abbr}</em>}
      {name}
    </span>
  );
}

const msgLabel = (a: OrgAgent) => (a.kind === "orch" ? "Message Helios" : realOf(a.id) ? "Message" : "Ask Helios");

export function OrchCard({ api }: { api: NodeApi }) {
  const a = ORCH;
  return (
    <section className={cls("oc-orch oc-node", api.cls(a.id))} data-node={a.id} style={vars({ "--dc": colorOf(a) })} {...api.bind(a.id)} aria-label="Helios, the orchestrator">
      <button type="button" className="oc-orch-well" onClick={() => api.open(a.id)} aria-label="Helios. Show details">
        <Well a={a} size={104} face={96} busy={api.busy === a.id} hero />
      </button>
      <div className="oc-orch-text">
        <span className="oc-lbl">
          Orchestrator · {DEPTS.length} teams · {ALL.length} agents
        </span>
        <button type="button" className="oc-orch-name" onClick={() => api.open(a.id)}>
          {a.name}
        </button>
        <Act l={api.line(a)} className="oc-orch-act" />
      </div>
      <button type="button" className="oc-msg is-lg" onClick={() => api.message(a.id)}>
        <Icon d={IC.chat} size={14} w={1.9} />
        {msgLabel(a)}
      </button>
    </section>
  );
}

export function TeamPanel({ d, api, i }: { d: Dept; api: NodeApi; i: number }) {
  const lead = leadOf(d);
  const subs = subsOf(d.id);
  return (
    <section className="oc-team" data-team={d.id} style={vars({ "--dc": d.color, "--i": i })} aria-label={d.name}>
      <header className="oc-team-h">
        <i className="oc-sw" />
        <h3>{d.name}</h3>
        <span>{subs.length + 1}</span>
      </header>
      <div className={cls("oc-lead oc-node", api.cls(lead.id))} data-node={lead.id} {...api.bind(lead.id)}>
        <button type="button" className="oc-lead-main" onClick={() => api.open(lead.id)} aria-label={`${lead.name}, team lead. ${STATUS[lead.status]}. Show details`}>
          <Well a={lead} size={68} face={68} busy={api.busy === lead.id} wellId={lead.id} />
          <span className="oc-lead-t">
            <small>Team lead</small>
            <b>{lead.name}</b>
            <Act l={api.line(lead)} />
          </span>
        </button>
      </div>
      <ul className="oc-rows" data-rows={d.id}>
        {subs.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className={cls("oc-row oc-node", s.status === "planned" && "is-planned", api.cls(s.id))}
              data-node={s.id}
              {...api.bind(s.id)}
              onClick={() => api.open(s.id)}
              aria-label={`${s.name}. ${STATUS[s.status]}. Show details`}
            >
              <Well a={s} size={40} face={40} busy={api.busy === s.id} />
              <span className="oc-row-t">
                <b>{s.name}</b>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
