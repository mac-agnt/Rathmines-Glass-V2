import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";
import AgentFace, { agentShell, stateColor } from "./AgentFace";
import { Avatar } from "./ui";
import { AGENT_DEFS, FACE_SHAPES, FACE_TINTS } from "../logic/data";
import { ORCH } from "../logic/orgData";
import "../styles/agent.css";

/* The parts that sit around an agent, shared by every agent screen.
   Design: docs/superpowers/specs/2026-12-01-agent-presence-design.md */

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

const Glyph = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Step glyphs, taken in turn when a step brings none: a prompt, a sheet, a copy, a send. */
const STEP_ICONS = [
  "M4 5h16v14H4z M8 10l3 2.5-3 2.5 M13.5 15H16",
  "M6 3h9l4 4v14H6z M14 3v5h5 M9 13h7 M9 17h5",
  "M9 9h11v11H9z M5 15V4h11",
  "M4 12 20 4l-6 16-3-7-7-1Z",
];

export type AgentStep = string | { label: string; icon?: string };

/** The three-row ticker: the step before, the one in hand, the one after. Rows roll up as `at` moves on.
    The current row is the only bright one and a shimmer passes through it while `live`.
    `loop` is for work with no end (what an agent is busy with right now): after the last row comes the first. */
export function AgentSteps({ steps, at, live = true, loop, solo, className }: { steps: AgentStep[]; at: number; live?: boolean; loop?: boolean; /** One line: only the step in hand shows; the others roll through. */ solo?: boolean; className?: string }) {
  const n = steps.length;
  const was = useRef<Record<number, number>>({});
  const offs: Record<number, number> = {};
  const now = n ? (loop ? ((at % n) + n) % n : Math.max(0, Math.min(n - 1, at))) : 0;
  const half = Math.floor(n / 2);
  for (let i = 0; i < n; i++) offs[i] = loop && n > 2 ? ((i - now + n + half) % n) - half : i - now;
  useEffect(() => {
    was.current = offs;
  });
  if (!n) return null;
  return (
    <ol className={cls("as", (n === 1 || solo) && "is-one", className)} aria-label="Steps">
      {steps.map((s, i) => {
        const step = typeof s === "string" ? { label: s } : s;
        const off = offs[i];
        if (Math.abs(off) > 2) return null;
        // A row that wraps from the top to the bottom must not slide through the middle.
        const jump = Math.abs(off - (was.current[i] ?? off)) > 1;
        return (
          <li
            key={i}
            className={cls("as-row", off === 0 && "is-now", off === 0 && live && "is-live", Math.abs(off) > 1 && "is-out", jump && "is-jump")}
            aria-current={off === 0 ? "step" : undefined}
            aria-hidden={Math.abs(off) > 1 ? true : undefined}
            style={{ "--off": off } as CSSProperties}
          >
            <Glyph d={step.icon || STEP_ICONS[i % STEP_ICONS.length]} size={14} />
            <span>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

type ChipFace = { shape?: string; tint?: string; state?: string };

/** An agent as a pill: its face in its own colour, its name, an outline in the same colour.
    For hand-offs, sub-agents and anywhere a row would be too much. */
export function AgentChip({ name, face, onClick, title, on, className, size = 20 }: { name: string; face: ChipFace; onClick?: () => void; title?: string; on?: boolean; className?: string; size?: number }) {
  const style = { "--ac": agentShell(face.tint || "#191c1f") } as CSSProperties;
  const inner = (
    <>
      <AgentFace shape={face.shape} tint={face.tint} state={face.state || "idle"} size={size} />
      <span className="ac-name">{name}</span>
    </>
  );
  return onClick ? (
    <button type="button" className={cls("ac", on && "is-on", className)} style={style} onClick={onClick} title={title} aria-pressed={on}>
      {inner}
    </button>
  ) : (
    <span className={cls("ac", className)} style={style} title={title}>
      {inner}
    </span>
  );
}

/** Lights a card from its bottom edge in the state's colour. Idle gives no light.
    Put it on the card itself (`as` picks the element); the content stays on top. */
export function AgentWash<T extends ElementType = "div">({
  state, strong, as, className, style, children, ...rest
}: { state?: string; strong?: boolean; as?: T; className?: string; style?: CSSProperties; children?: ReactNode } & Record<string, unknown>) {
  const Tag = (as || "div") as ElementType;
  const lit = !!state && state !== "idle";
  return (
    <Tag className={cls("aw", lit && "is-lit", strong && "is-strong", className)} data-wash={state || "idle"} style={{ ...(style || {}), "--wash": stateColor(state) } as CSSProperties} {...rest}>
      {children}
    </Tag>
  );
}

/** When a run fails or an agent is getting back on its feet: what happened, why, and one round action. */
export function AgentNote({ kind = "error", title, reason, action, onAction, className }: {
  kind?: "error" | "recovering"; title: string; reason?: string; action?: string; onAction?: () => void; className?: string;
}) {
  return (
    <div className={cls("an", "is-" + kind, className)} role={kind === "error" ? "alert" : "status"}>
      {kind === "recovering" && <span className="an-spin" aria-hidden="true" />}
      <div className="an-text">
        <b>{title}</b>
        {reason && <span>{reason}</span>}
      </div>
      {action && onAction && (
        <button type="button" className="an-act" onClick={onAction} aria-label={action} title={action}>
          <Glyph d="M20 12a8 8 0 0 1-13.7 5.6 M4 12a8 8 0 0 1 13.7-5.6 M17 3v4h-4 M7 21v-4h4" size={16} />
        </button>
      )}
    </div>
  );
}

/** A thin bar whose head glows. value runs 0 to 1. */
export function AgentProgress({ value, label, className }: { value: number; label?: string; className?: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cls("ap", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
      {label && (
        <div className="ap-top">
          <span>{label}</span>
          <b>{Math.round(v * 100)}%</b>
        </div>
      )}
      <div className="ap-track" style={{ "--v": v } as CSSProperties}>
        <i className="ap-fill" />
        <i className="ap-head" />
      </div>
    </div>
  );
}


const REAL = new Map<string, { shape: string; tint: string }>((AGENT_DEFS as any[]).map((a) => [String(a.name).toLowerCase(), { shape: a.shape, tint: a.tint }]));

/** The look of whoever a name belongs to, when it is an agent: one of ours by name, Helios, or
    anything called "… Agent" (which gets a steady look from its name). People return null. */
export function agentLook(name: string): { shape: string; tint: string } | null {
  const key = name.trim().toLowerCase();
  // "Briefing Agent" is our Briefing: try the name with and without the word.
  const real = REAL.get(key) || REAL.get(key.replace(/\s+agent$/, ""));
  if (real) return real;
  if (key === "helios" || key === "pulse") return { shape: ORCH.shape, tint: ORCH.tint };
  if (!/\b(agent|bot|assistant)$/.test(key)) return null;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return { shape: (FACE_SHAPES as string[][])[h % FACE_SHAPES.length][0], tint: (FACE_TINTS as string[][])[(h >>> 4) % FACE_TINTS.length][0] };
}

/** Who did something, in a feed or a table: an agent shows its face, a person their initials. */
export function ActorFace({ name, size = 24, state }: { name: string; size?: number; state?: string }) {
  const look = agentLook(name);
  if (!look) return <Avatar name={name} size={size} />;
  return (
    <span className="af" title={name} style={{ width: size, height: size }}>
      <AgentFace shape={look.shape} tint={look.tint} state={state || "idle"} size={size} />
    </span>
  );
}
