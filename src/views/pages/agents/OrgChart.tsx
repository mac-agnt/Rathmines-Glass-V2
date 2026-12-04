import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Btn, Card, Drawer, IconBtn, Menu, PageHead, type MenuItem } from "../../../components/ui";
import { usePersist } from "../../../components/usePersist";
import "../../../styles/orgchart.css";
import { TeamSeg, openAgentChat, useAskHelios } from "./nav";
import { Inspector } from "./OrgInspector";
import { Act, Icon, OrchCard, TeamPanel, Well, cls, type Line, type NodeApi } from "./OrgParts";
import {
  ACT,
  ALL,
  BY_ID,
  COUNTS,
  DEPTS,
  ORCH,
  SCENARIOS,
  STATUS,
  STATUS_VAR,
  activityOf,
  arcPath,
  boxIn,
  circleOf,
  colorOf,
  cycles,
  measure,
  realOf,
  treeLink,
  wiresFor,
  type Geo,
  type OrgAgent,
  type Scenario,
  type Status,
} from "./orgModel";
import { still, useCamera } from "./useCamera";

/* Agents › Org chart. Helios on top and a panel per team (lead plus members, wired as a
   tree), sized so every agent is on screen at once. You can lean in and look around, but
   the chart never leaves the frame (useCamera). Hover an agent to see its circle, click it
   for the inspector, or run a workflow to watch the handoff chain play out.
   What the teams read and write lives in Records › Data. */

type RunState = "rest" | "running" | "done" | "trail";
type Run = {
  sc: string;
  state: RunState;
  i: number;
  busy: string | null;
  done: string[];
  lit: string[];
  arcs: [string, string][];
  pulse: { from: string; to: string; i: number } | null;
  msg: string;
};
const REST: Run = { sc: "", state: "rest", i: -1, busy: null, done: [], lit: [], arcs: [], pulse: null, msg: "" };
const ORDER: Record<string, number> = Object.fromEntries(ALL.map((a, i) => [a.id, i]));
const STATUSES: Status[] = ["live", "idle", "approval", "planned"];

/** One step of a workflow: the agent before hands to this one, along a tree wire or a handoff arc. */
function advance(r: Run, sc: Scenario, i: number): Run {
  const [id, msg] = sc.steps[i];
  const prev = i > 0 ? sc.steps[i - 1][0] : null;
  const a = BY_ID[id];
  const lit = new Set(r.lit);
  if (a?.dept) lit.add("e:" + a.dept);
  if (a?.kind === "sub") lit.add("m:" + id);
  let arcs = r.arcs;
  if (prev && prev !== id) {
    const link = treeLink(prev, id);
    if (link) lit.add(link.id);
    else arcs = arcs.concat([[prev, id]]);
  }
  return {
    ...r,
    i,
    busy: id,
    done: prev && !r.done.includes(prev) ? r.done.concat([prev]) : r.done,
    lit: [...lit],
    arcs,
    pulse: prev && prev !== id ? { from: prev, to: id, i } : null,
    msg,
  };
}

function useReducedMotion() {
  const [r, setR] = useState(still);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const f = () => setR(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return r;
}

const nodeOf = (el: EventTarget | null) => {
  const n = el instanceof Element ? el.closest("[data-pill],[data-node]") : null;
  return n ? n.getAttribute("data-pill") || n.getAttribute("data-node") : null;
};
const sameGeo = (a: Geo | null, b: Geo) => !!a && JSON.stringify(a) === JSON.stringify(b);

export default function OrgChart({ v }: { v: any }) {
  const vp = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const geoRef = useRef<Geo | null>(null);
  geoRef.current = geo;
  const [hover, setHover] = useState<string | null>(null);
  const [legend, setLegend] = useState<Status | null>(null);
  const [pinned, setPinned] = useState<Status | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [hint, setHint] = useState(true);
  const [scenario, setScenario] = usePersist<string>("org.scenario", SCENARIOS[0].id);
  const [focusReq, setFocusReq] = usePersist<string>("org.focus", "");
  const [run, setRun] = useState<Run>(REST);
  const reduce = useReducedMotion();
  const askHelios = useAskHelios(v);
  const running = run.state === "running";
  const sc = SCENARIOS.find((s) => s.id === scenario) || SCENARIOS[0];
  const runSc = SCENARIOS.find((s) => s.id === run.sc);

  // The status pill floats over the canvas. When the camera parks Helios's own card under it
  // (zoomed in on an agent), the resting pill steps aside: it only repeats what that card says.
  const pill = useRef<HTMLDivElement>(null);
  const [tucked, setTucked] = useState(false);
  const remeasure = useCallback(() => {
    const w = world.current;
    if (!w) return;
    const next = measure(w);
    setGeo((prev) => (sameGeo(prev, next) ? prev : next));
    const p = pill.current;
    const o = w.querySelector<HTMLElement>(".oc-orch");
    if (p && o) {
      const a = p.getBoundingClientRect();
      const b = o.getBoundingClientRect();
      setTucked(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
    }
  }, []);
  const camera = useCamera(vp, world, pct, { top: 86, bottom: 66, onMove: () => setHint(false), onSettle: remeasure });
  const { fit, fitted, focusOn } = camera;
  const refit = useCallback(
    (animate = false) => {
      const g = geoRef.current;
      fit(animate, fitted.current === "org" && g ? g.orgBottom : undefined);
    },
    [fit, fitted],
  );

  // First layout: measure, then frame the org (Helios and the teams). Fonts can land later, so do it again then.
  useLayoutEffect(() => {
    const w = world.current;
    if (!w) return;
    const g = measure(w);
    setGeo(g);
    geoRef.current = g;
    fit(false, g.orgBottom);
    let alive = true;
    document.fonts?.ready.then(() => {
      if (!alive) return;
      remeasure();
      requestAnimationFrame(() => alive && fitted.current && refit());
    });
    return () => {
      alive = false;
    };
  }, [fit, fitted, refit, remeasure]);

  // Wires follow the layout: any panel changing size re-measures; a resized viewport re-frames if untouched.
  useEffect(() => {
    const w = world.current;
    const v0 = vp.current;
    if (!w || !v0) return;
    let raf = 0;
    const soon = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        remeasure();
        if (fitted.current) refit();
        else camera.apply(); // a resized frame pulls the chart back inside it
      });
    };
    const ro = new ResizeObserver(soon);
    ro.observe(w);
    ro.observe(v0);
    w.querySelectorAll("[data-team],[data-node]").forEach((el) => ro.observe(el));
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [refit, remeasure, fitted, camera]);

  // The how-to hint steps aside after a while, or as soon as the canvas is moved.
  useEffect(() => {
    const t = window.setTimeout(() => setHint(false), 9000);
    return () => window.clearTimeout(t);
  }, []);

  // Working agents cycle through what they are doing, a few at a time.
  useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setTick((n) => n + 1);
    }, 3200);
    return () => window.clearInterval(t);
  }, [reduce]);

  // Arriving from Agents › Team with an agent in mind: frame it and point it out.
  useEffect(() => {
    if (!focusReq || !geo) return;
    const b = geo.nodes[focusReq];
    if (b) {
      focusOn(b, 0.9, false);
      setFlash(focusReq);
      const t = window.setTimeout(() => setFlash(null), 2600);
      setFocusReq("");
      return () => window.clearTimeout(t);
    }
    setFocusReq("");
  }, [focusReq, geo, focusOn, setFocusReq]);

  // Runs play on timers; leaving the page stops them.
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  /** Every workflow happens between Helios and the teams, so a run frames that part. */
  const frameOrg = () => {
    if (geoRef.current) fit(true, geoRef.current.orgBottom);
  };
  const play = (id = scenario) => {
    const s = SCENARIOS.find((x) => x.id === id) || SCENARIOS[0];
    clearTimers();
    setSel(null);
    setHover(null);
    setRun({ ...REST, sc: s.id, state: "running", msg: "Starting: " + s.name });
    frameOrg();
    const gap = reduce ? 1300 : 1750;
    const lead = 650;
    s.steps.forEach((_, i) => timers.current.push(window.setTimeout(() => setRun((r) => advance(r, s, i)), lead + i * gap)));
    // The last agent works for a beat, the pill reads out how it ended, then the trail stays for a look.
    const last = lead + (s.steps.length - 1) * gap;
    const doneMsg = s.done || "Done. Anything that needs you is waiting in Approvals.";
    timers.current.push(
      window.setTimeout(
        () => setRun((r) => ({ ...r, state: "done", busy: null, pulse: null, done: r.busy && !r.done.includes(r.busy) ? r.done.concat([r.busy]) : r.done, msg: doneMsg })),
        last + 1500,
      ),
    );
    timers.current.push(window.setTimeout(() => setRun((r) => ({ ...r, state: "trail" })), last + 5200));
  };
  const clearRun = () => {
    clearTimers();
    setRun(REST);
  };

  /* ── who is in focus ─────────────────────────────────────────────────── */
  const circle = useMemo(() => (hover && !running ? circleOf(hover) : null), [hover, running]);
  const status = legend || pinned;
  const focusIds = useMemo<Set<string> | null>(() => {
    if (circle) return circle.ids;
    if (status) return new Set(ALL.filter((a) => a.status === status).map((a) => a.id));
    return null;
  }, [circle, status]);
  const partners = useMemo(() => {
    if (!hover || !circle) return new Set<string>();
    return new Set(circle.arcs.flatMap(([a, b]) => [a, b]).filter((x) => x !== hover));
  }, [hover, circle]);
  const hl = (id: string) => (status ? BY_ID[id]?.status === status : partners.has(id) || flash === id);

  const line = (a: OrgAgent): Line => {
    if (running && run.busy === a.id) return { text: run.msg, key: "run" + run.i, cls: "is-busy" };
    const idx = cycles(a) ? Math.floor((tick + (ORDER[a.id] % 2)) / 2) : 0;
    const text = activityOf(a, idx);
    return {
      text,
      key: text,
      cls: a.status === "approval" ? "is-wait" : a.status === "planned" ? "is-planned" : a.status === "live" && ACT[a.id] ? "is-shimmer" : "",
    };
  };

  /** Tabbing onto something off screen moves the camera to it; the canvas itself never scrolls. */
  const reveal = (el: HTMLElement) => {
    const w = world.current;
    const view = vp.current;
    if (!w || !view) return;
    const b = boxIn(el, w);
    const { x, y, s } = camera.cam.current;
    const l = x + b.x * s;
    const t = y + b.y * s;
    if (l < 8 || t < 86 || l + b.w * s > view.clientWidth - 8 || t + b.h * s > view.clientHeight - 66) focusOn(b, Math.max(s, 0.6));
  };

  /** The part of the canvas the inspector drawer leaves uncovered, as a width from its left edge. */
  const uncovered = () => {
    const view = vp.current;
    if (!view) return 0;
    const r = view.getBoundingClientRect();
    const sheet = window.innerWidth - Math.min(440, window.innerWidth - 24) - 12;
    return Math.max(240, Math.min(r.width, sheet - r.left));
  };
  const open = (id: string, team = false) => {
    if (camera.dragged.current) return;
    setSel(id);
    if (team) {
      const a = BY_ID[id];
      const g = geoRef.current;
      const box = a?.dept && g ? g.teams[a.dept] : null;
      const view = vp.current;
      const w = uncovered();
      if (box && view) focusOn(box, Math.min(0.9, (view.clientHeight - 150) / box.h, (w - 60) / box.w), true, w / 2);
    }
  };
  /** From an inspector link: move to that agent and keep it clear of the open drawer. */
  const pick = (id: string) => {
    setSel(id);
    const b = geoRef.current?.nodes[id];
    if (b) focusOn(b, Math.max(camera.cam.current.s, 0.85), true, uncovered() / 2);
  };
  const message = (id: string) => {
    if (camera.dragged.current) return;
    const a = BY_ID[id];
    if (!a) return;
    setSel(null);
    if (realOf(id)) {
      openAgentChat(v, id);
      return;
    }
    if (a.kind === "orch") askHelios();
    else askHelios(a.ask || `What does ${a.name} do for us?`);
  };

  const api: NodeApi = {
    cls: (id) =>
      cls(
        focusIds && !focusIds.has(id) && "is-dim",
        hl(id) && "is-hl",
        sel === id && "is-sel",
        run.busy === id && "is-busy",
        run.done.includes(id) && run.busy !== id && "is-done",
      ),
    bind: (id) => ({
      onPointerEnter: () => setHover(id),
      onPointerLeave: (e) => setHover(nodeOf(e.relatedTarget)),
      onFocus: (e) => {
        setHover(nodeOf(e.target) || id);
        if (e.target instanceof HTMLElement && e.target.matches(":focus-visible")) reveal(e.target);
      },
      onBlur: (e) => setHover(nodeOf(e.relatedTarget)),
    }),
    open,
    message,
    line,
    busy: running ? run.busy : null,
  };

  /* ── wires ───────────────────────────────────────────────────────────── */
  const wires = useMemo(() => (geo ? wiresFor(geo) : []), [geo]);
  const lit = useMemo(() => {
    const s = new Set(run.lit);
    circle?.wires.forEach((w) => s.add(w));
    return s;
  }, [run.lit, circle]);
  const arcs = useMemo(() => {
    if (!geo) return [];
    const out: { key: string; d: string; color: string; moving: boolean }[] = [];
    const seen = new Set<string>();
    const add = (from: string, to: string, moving: boolean) => {
      const key = from + ">" + to;
      if (seen.has(key)) return;
      const d = arcPath(geo, from, to);
      if (!d) return;
      seen.add(key);
      out.push({ key, d, color: colorOf(BY_ID[to]), moving: moving && !reduce });
    };
    run.arcs.forEach(([a, b]) => add(a, b, running));
    circle?.arcs.forEach(([a, b]) => add(a, b, true));
    return out;
  }, [geo, run.arcs, running, circle, reduce]);
  const pulse = useMemo(() => {
    if (!geo || !run.pulse || reduce) return null;
    const { from, to, i } = run.pulse;
    const link = treeLink(from, to);
    if (link) {
      const w = wires.find((x) => x.id === link.id);
      return w ? { key: "p" + i, d: w.d, color: colorOf(BY_ID[to]), reverse: link.reverse } : null;
    }
    const d = arcPath(geo, from, to);
    return d ? { key: "p" + i, d, color: colorOf(BY_ID[to]), reverse: false } : null;
  }, [geo, run.pulse, wires, reduce]);
  const focusActive = !!focusIds;

  /* ── status pill ─────────────────────────────────────────────────────── */
  const pillAgent = running && run.busy ? BY_ID[run.busy] : ORCH;
  const steps = runSc ? runSc.steps.length : 0;
  const liveNow = COUNTS.live || 0;

  const selAgent = sel ? BY_ID[sel] : null;
  const menu: MenuItem[] = SCENARIOS.map((s) => ({
    label: s.name,
    icon: s.id === scenario ? <Icon d="m5 12.5 4.5 4.5L19 7.5" size={13} w={2.4} /> : <span />,
    onSelect: () => setScenario(s.id),
  }));

  return (
    <div className="ui-page is-wide oc">
      <PageHead
        title="Org chart"
        sub={`${ALL.length} agents · ${DEPTS.length} teams · ${COUNTS.live || 0} live · ${COUNTS.approval || 0} waiting on a person`}
      >
        <TeamSeg v={v} value="org" />
        <span className="ui-spacer" />
        <Menu
          label="Workflow to run"
          align="end"
          items={menu}
          trigger={(isOpen, toggle) => (
            <Btn onClick={toggle} aria-haspopup="menu" aria-expanded={isOpen} icon={<Icon d="M5 6h6 M5 12h10 M5 18h14 M17 4l3 2-3 2" size={14} w={1.9} />} className="oc-flow">
              <span className="oc-flow-name">{sc.name}</span>
              <Icon d="m6 9 6 6 6-6" size={12} w={2.4} />
            </Btn>
          )}
        />
        {running ? (
          <Btn icon={<Icon d="M7 7h10v10H7z" size={12} w={2.4} />} onClick={clearRun}>
            Stop
          </Btn>
        ) : (
          <Btn variant="primary" icon={<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>} onClick={() => play()}>
            Run
          </Btn>
        )}
      </PageHead>

      <Card className="oc-stage" pad={false} style={{ "--i": 1 } as CSSProperties}>
        <div ref={vp} className="oc-viewport" tabIndex={0} role="region" aria-label="Org chart. Every agent is on screen. Drag to look around, plus and minus zoom, 0 goes back to everything.">
          <div ref={world} className={cls("oc-world", focusActive && "has-focus", running && "is-running")}>
            {geo && (
              <svg className="oc-wires" width={geo.w} height={geo.h} aria-hidden="true">
                {[false, true].map((on) => (
                  <g key={String(on)}>
                    {wires
                      .filter((w) => lit.has(w.id) === on)
                      .map((w) => (
                        <path key={w.id} d={w.d} className={cls("oc-w", "is-" + w.kind, on && "is-lit")} style={{ "--wc": w.color } as CSSProperties} />
                      ))}
                  </g>
                ))}
                <g>
                  {arcs.map((a) => (
                    <path key={a.key} d={a.d} className={cls("oc-arc", a.moving && "is-moving")} style={{ "--wc": a.color } as CSSProperties} />
                  ))}
                </g>
                {pulse && (
                  <path key={pulse.key} d={pulse.d} pathLength={1} className={cls("oc-pulse", pulse.reverse && "is-rev")} style={{ "--wc": pulse.color } as CSSProperties} />
                )}
              </svg>
            )}
            <OrchCard api={api} />
            <div className="oc-teams">
              {DEPTS.map((d, i) => (
                <TeamPanel key={d.id} d={d} api={api} i={i} />
              ))}
            </div>
          </div>
        </div>

        <div
          ref={pill}
          className={cls("oc-pill", "is-" + run.state, tucked && run.state === "rest" && "is-tucked")}
          role="status"
          aria-live={running || run.state === "done" ? "polite" : "off"}
          aria-hidden={tucked && run.state === "rest" ? true : undefined}
          style={{ "--dc": colorOf(pillAgent) } as CSSProperties}
        >
          <div className="oc-pill-in" key={run.state + ":" + (running ? run.busy || "start" : "")}>
            <Well a={pillAgent} size={40} face={30} busy={running} />
            <div className="oc-pill-t">
              <b>{run.state === "done" ? "Done" : run.state === "trail" ? runSc?.name : running && run.busy ? pillAgent.name : running ? runSc?.name : "Helios"}</b>
              {run.state === "trail" ? (
                <span className="oc-act">{steps} steps, last run just now</span>
              ) : running || run.state === "done" ? (
                <Act l={{ text: run.msg, key: "m" + run.i + run.state, cls: running ? "is-busy" : "" }} />
              ) : (
                <Act l={line(ORCH)} />
              )}
            </div>
          </div>
          <div className="oc-pill-meta">
            {running || run.state === "done" ? (
              <>
                <span className="oc-ticks" aria-hidden="true">
                  {Array.from({ length: steps }, (_, k) => (
                    <i key={k} className={k <= run.i || run.state === "done" ? "is-on" : undefined} />
                  ))}
                </span>
                <span>
                  {run.state === "done" ? steps : Math.max(0, run.i + 1)} of {steps}
                </span>
              </>
            ) : run.state === "trail" ? (
              <>
                <Btn size="sm" variant="ghost" onClick={() => play(run.sc)}>
                  Replay
                </Btn>
                <Btn size="sm" variant="ghost" onClick={clearRun}>
                  Clear
                </Btn>
              </>
            ) : (
              <span className="oc-live">
                <i />
                {liveNow} live
              </span>
            )}
          </div>
        </div>

        <div className="oc-legend" role="group" aria-label="Highlight by status">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={pinned === s}
              onPointerEnter={() => setLegend(s)}
              onPointerLeave={() => setLegend(null)}
              onFocus={() => setLegend(s)}
              onBlur={() => setLegend(null)}
              onClick={() => setPinned((p) => (p === s ? null : s))}
              title={`Highlight agents that are ${STATUS[s].toLowerCase()}`}
            >
              <i style={{ background: STATUS_VAR[s] }} />
              <span>{STATUS[s]}</span>
              <b>{COUNTS[s] || 0}</b>
            </button>
          ))}
        </div>

        <div className="oc-zoom" role="group" aria-label="Zoom">
          <IconBtn label="Zoom out" onClick={() => camera.zoomBy(0.8)}>
            <Icon d="M5 12h14" size={14} w={2.2} />
          </IconBtn>
          <button type="button" className="oc-pct" onClick={() => fit(true)} aria-label="Back to every agent on screen" title="Back to everything">
            <span ref={pct}>100%</span>
          </button>
          <IconBtn label="Zoom in" onClick={() => camera.zoomBy(1.25)}>
            <Icon d="M12 5v14 M5 12h14" size={14} w={2.2} />
          </IconBtn>
        </div>

        <p className={cls("oc-hint", !hint && "is-gone")} aria-hidden="true">
          Drag to look around · Pinch or Ctrl and scroll to lean in
        </p>
      </Card>

      <Drawer open={!!selAgent} onClose={() => setSel(null)} title={selAgent?.name || ""} sub={selAgent?.role} width={440}>
        {selAgent && (
          <div key={selAgent.id}>
            <Inspector a={selAgent} line={line(selAgent)} onPick={pick} onMessage={message} />
          </div>
        )}
      </Drawer>
    </div>
  );
}

