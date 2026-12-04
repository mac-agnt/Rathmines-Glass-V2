import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import AgentFace, { agentShell } from "../../components/AgentFace";
import { AgentChip, AgentNote, AgentWash } from "../../components/agent";
import { Btn, Card, IconBtn } from "../../components/ui";
import { AGENT_DEFS } from "../../logic/data";
import "../../styles/home-bots.css";
import { ACT } from "./agents/orgModel";
import * as M from "../topbar/model";

/* Home's agents widget (it took the Action inbox's place in the rail). Four agents at a glance,
   the ones that need you first. Press one and it grows into the widget: its name, the steps it
   is on, the one thing it needs from you, or that it is done. Press it again to go back. The
   header switches between the faces and a list of names.

   The moves are one choreography, played once when Home opens and then left still:
   press, the face rises and turns into the hero while the others swirl away, the name and the
   steps arrive from below; it shrinks into the list and the names unroll; a name grows into
   the done face; it shrinks home and the others fly back. After that nothing moves until you
   press: each press plays its own part of the same choreography and comes to rest.

   What an agent needs is the open NOTIFY need it raised (`by`), so acting here clears the same
   item in the top bar, the brief and Approvals. */

type Agent = { id: string; name: string; shape: string; tint: string; state: string; preview?: string; group?: boolean };
type Bot = { a: Agent; state: string; need: M.Need | null };
type Box = { x: number; y: number; w: number };
type View = "grid" | "list";
/** The agent filling the widget. `as` is set only by the opening choreography, which shows work, then done. */
type Focus = { id: string; as?: "working" | "complete" };
type Props = { v: any; i: number; edit: boolean; leaving: boolean; remove: () => void };

const TEAM = (AGENT_DEFS as Agent[]).filter((a) => !a.group);
const RANK: Record<string, number> = { attention: 0, waiting: 1, working: 2, thinking: 2, complete: 3, idle: 4 };
const SHOWN = 4;
/** The opening plays once per visit to the app, not every time Home is shown. */
let played = false;
const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const boxOf = (el: Element | null | undefined): Box | null => {
  const r = el?.getBoundingClientRect();
  return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null;
};
const SPRING = "cubic-bezier(.3,1.3,.45,1)";
const STEP_GLYPHS = ["M9 9h11v11H9z M5 15V4h11", "M4 5h16v11H4z M2 20h20", "M4 5h16v14H4z M8 10l3 2.5-3 2.5 M13.5 15H16"];
const Glyph = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** The steps under a working agent: each one arrives at the bottom and pushes the earlier ones up and back. */
function Stack({ steps }: { steps: string[] }) {
  const rows = steps.slice(0, 3);
  return (
    <ol className="hb-stack" style={{ "--n": rows.length } as CSSProperties} aria-label="Steps">
      {rows.map((s, k) => (
        <li key={s} className={k === rows.length - 1 ? "is-now" : undefined} aria-current={k === rows.length - 1 ? "step" : undefined} style={{ "--r": rows.length - 1 - k, "--k": k } as CSSProperties}>
          <Glyph d={STEP_GLYPHS[k % STEP_GLYPHS.length]} size={13} />
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

export default function HomeBots({ v, i, edit, leaving, remove }: Props) {
  const N = v.notify;
  const [view, setView] = useState<View>("grid");
  const [focus, setFocus] = useState<Focus | null>(null);
  /** The view being left, kept on screen for the moment its faces take to get out of the way. */
  const [ghost, setGhost] = useState<View | null>(null);
  const [pressing, setPressing] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  /** How the faces come in: "pop" on a fresh view, "back" when one of them is shrinking home from the hero. */
  const [enter, setEnter] = useState<"pop" | "back">("pop");
  const [last, setLast] = useState("");
  const [just, setJust] = useState<Record<string, string>>({});
  const stage = useRef<HTMLDivElement>(null);
  const from = useRef<Box | null>(null);
  const timers = useRef<number[]>([]);
  // The opening runs on timers set when the widget mounts, so they read the view from here, not from that first render.
  const viewNow = useRef<View>(view);
  viewNow.current = view;

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const stop = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => stop, []);

  const needs = M.openNeeds(N?.resolved || {}, N?.approved || {}, {}, Date.now());
  const bots: Bot[] = TEAM.map((a) => {
    const need = needs.find((n) => n.by === a.id) || null;
    const state = need ? (need.tone === "bad" ? "attention" : "waiting") : just[a.id] ? "complete" : a.state === "waiting" || a.state === "attention" ? "complete" : a.state;
    return { a, state, need };
  });
  // Four at a time, the ones that need you first. The order holds while one is open, so nothing jumps.
  const order = useRef<string[]>([]);
  if ((!focus && !ghost) || !order.current.length) {
    const ranked = bots.slice().sort((x, y) => (RANK[x.state] ?? 5) - (RANK[y.state] ?? 5));
    const top = ranked.slice(0, SHOWN);
    // Keep one agent at work in sight, so the widget never reads as a list of chores.
    const atWork = ranked.find((b) => b.state === "working" || b.state === "thinking");
    if (atWork && !top.includes(atWork)) top[top.length - 1] = atWork;
    order.current = top.map((b) => b.a.id);
  }
  const shown = order.current.map((id) => bots.find((b) => b.a.id === id)).filter((b): b is Bot => !!b);
  const open = focus ? bots.find((b) => b.a.id === focus.id) || null : null;
  const openState = focus?.as || open?.state || "idle";
  const waiting = bots.filter((b) => b.need).length;
  const busy = bots.filter((b) => b.state === "working" || b.state === "thinking").length;

  /* The face you press is the face that grows: the hero starts where the small one sat and
     springs to its place, and on the way back the small one starts where the hero was. */
  useLayoutEffect(() => {
    const a = from.current;
    from.current = null;
    const root = stage.current;
    if (!a || !root || still()) return;
    const el = root.querySelector<HTMLElement>(focus ? ".hb-hero" : view === "grid" ? `.hb-cell[data-bot="${last}"]` : `.hb-chip[data-bot="${last}"] .sc-host`);
    const b = boxOf(el);
    if (!el || !b) return;
    el.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.w / b.w})` }, { transform: "none" }], { duration: focus ? 520 : 560, easing: SPRING });
  }, [focus, view, last]);

  const faceOf = (id: string) => stage.current?.querySelector(`[data-bot="${id}"] .sc-host`);
  /** Grow an agent into the widget from wherever its small face is. */
  const grow = (id: string, as?: Focus["as"]) => {
    from.current = boxOf(faceOf(id));
    setLast(id);
    setPressing(null);
    setClosing(false);
    setGhost(viewNow.current);
    later(() => setGhost(null), 440);
    setFocus({ id, as });
  };
  /** A press: the face gives for a beat, then rises. */
  const press = (id: string, as?: Focus["as"]) => {
    if (still()) return grow(id, as);
    setPressing(id);
    later(() => grow(id, as), 230);
  };
  /** The words leave first, then the hero shrinks back into the grid or the list. */
  const shrink = (to: View = viewNow.current) => {
    const go = () => {
      from.current = boxOf(stage.current?.querySelector(".hb-hero .sc-host"));
      setEnter("back");
      setView(to);
      setFocus(null);
      setClosing(false);
    };
    if (still()) return go();
    setClosing(true);
    later(go, 260);
  };

  // The opening: the reference choreography, once, then everything rests.
  useEffect(() => {
    if (played || edit || still()) return;
    played = true;
    const star = (shown.find((b) => b.state === "working" || b.state === "thinking") || shown[0])?.a.id;
    if (!star) return;
    const t0 = 900;
    later(() => press(star, "working"), t0);
    later(() => shrink("list"), t0 + 3350);
    later(() => press(star, "complete"), t0 + 6650);
    later(() => shrink("grid"), t0 + 11000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Anything you do takes over from the opening.
  const pick = (id: string) => {
    stop();
    setGhost(null);
    press(id);
  };
  const back = () => {
    stop();
    shrink();
  };
  const flip = () => {
    stop();
    if (focus) return shrink();
    setEnter("pop");
    setView(view === "grid" ? "list" : "grid");
  };
  const act = (b: Bot) => {
    const n = b.need;
    if (!n) return;
    stop();
    if (n.act.ask && !n.act.done) return N.ask(n.act.ask);
    if (n.act.run) return n.act.run();
    setJust((j) => ({ ...j, [b.a.id]: n.act.done || "Done" }));
    N.resolve(n.key, n.approval);
  };

  const steps = (b: Bot) => (ACT[b.a.id]?.length ? ACT[b.a.id] : [b.a.preview || "Working"]);
  const word = (b: Bot) => (b.need ? (b.state === "attention" ? "needs a fix" : "needs you") : b.state === "working" || b.state === "thinking" ? "working" : "up to date");
  const face = (b: Bot, size: number) => <AgentFace shape={b.a.shape} tint={b.a.tint} state={b.state} size={size} greet={false} />;

  const grid = (away: boolean) => (
    <div className={cls("hb-grid", away && "is-away")} data-enter={enter} aria-hidden={away || undefined}>
      {shown.map((b, k) => (
        <button
          key={b.a.id}
          type="button"
          className={cls("hb-cell", pressing === b.a.id && "is-pressing", away && focus?.id === b.a.id && "is-gone", !away && enter === "back" && last === b.a.id && "is-home")}
          data-bot={b.a.id}
          style={{ "--c": agentShell(b.a.tint), "--k": k, "--ox": k % 2 ? "-64px" : "64px", "--oy": k > 1 ? "-61px" : "61px" } as CSSProperties}
          onClick={() => pick(b.a.id)}
          tabIndex={away ? -1 : undefined}
          aria-label={`${b.a.name}, ${word(b)}`}
          title={`${b.a.name}: ${word(b)}`}
        >
          {face(b, 76)}
        </button>
      ))}
    </div>
  );
  const list = (away: boolean) => (
    <div className={cls("hb-list", away && "is-away")} data-enter={enter} aria-hidden={away || undefined}>
      {shown.map((b, k) => (
        <span
          key={b.a.id}
          className={cls("hb-chip", pressing === b.a.id && "is-pressing", away && focus?.id === b.a.id && "is-gone", !away && enter === "back" && last === b.a.id && "is-home")}
          data-bot={b.a.id}
          style={{ "--k": k } as CSSProperties}
        >
          <AgentChip name={b.a.name} face={{ shape: b.a.shape, tint: b.a.tint, state: b.state }} size={28} title={`${b.a.name}: ${word(b)}`} onClick={() => pick(b.a.id)} />
        </span>
      ))}
    </div>
  );

  return (
    <Card
      className={cls("hm-w hb", edit && "is-edit", leaving && "is-leaving")}
      style={{ "--i": i } as CSSProperties}
      title="Agents"
      meta={waiting ? `${waiting} ${waiting === 1 ? "needs" : "need"} you · ${busy} working` : `${busy} working · nothing needs you`}
      actions={
        edit ? (
          <IconBtn label="Remove Agents" onClick={remove}>
            <Glyph d="M6 6l12 12 M18 6 6 18" />
          </IconBtn>
        ) : (
          <IconBtn label={focus ? "Back to all agents" : view === "grid" ? "Show names" : "Show faces"} onClick={flip}>
            <Glyph d={focus ? "M15 6l-6 6 6 6" : view === "grid" ? "M9 6.5h10.5 M9 12h10.5 M9 17.5h10.5 M4.5 6.5h.01 M4.5 12h.01 M4.5 17.5h.01" : "M4.5 4.5h6.2v6.2H4.5Z M13.3 4.5h6.2v6.2h-6.2Z M4.5 13.3h6.2v6.2H4.5Z M13.3 13.3h6.2v6.2h-6.2Z"} />
          </IconBtn>
        )
      }
    >
      <div ref={stage} className="hb-stage">
        {(!open || ghost) && ((ghost || view) === "grid" ? grid(!!open) : list(!!open))}
        {open && (
          <AgentWash state={openState} strong className={cls("hb-focus", closing && "is-closing")} key={open.a.id + ":" + openState}>
            <span className="hb-name">{open.a.name}</span>
            <button type="button" className="hb-hero" onClick={back} aria-label={`${open.a.name}, ${word(open)}. Back to all agents`}>
              <AgentFace look="hero" shape={open.a.shape} tint={open.a.tint} state={openState} size={132} greet={false} />
            </button>
            <div className="hb-foot">
              {focus?.as === "working" || (!focus?.as && !open.need && (openState === "working" || openState === "thinking")) ? (
                <Stack steps={steps(open)} />
              ) : focus?.as === "complete" || !open.need ? (
                <div className="hb-done">
                  <Glyph d="m5 12.5 4.5 4.5L19 7.5" />
                  <span>{(!focus?.as && just[open.a.id]) || "Done"}</span>
                </div>
              ) : openState === "attention" ? (
                <AgentNote title={open.need.title} reason={open.need.meta} action={open.need.act.label} onAction={() => act(open)} />
              ) : (
                <div className="hb-need">
                  <b>{open.need.title}</b>
                  <span>{open.need.meta}</span>
                  <Btn size="sm" variant="primary" onClick={() => act(open)}>
                    {open.need.act.label}
                  </Btn>
                </div>
              )}
            </div>
          </AgentWash>
        )}
      </div>
    </Card>
  );
}
