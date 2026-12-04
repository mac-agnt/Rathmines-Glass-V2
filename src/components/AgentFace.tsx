import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { css } from "../runtime/template";
import { FACE_TINTS } from "../logic/data";
import { HELLO_MS, calm, eyePose, helloFace, pokeFace, restOf, trackFace } from "./agentGaze";
import type { GazeEye, GazeSpec } from "./agentGaze";
import "../styles/agent-face.css";

/* Every agent is the same character: a ball with two eyes.
   - flat: the agent's own bright colour, eyes in its deep tone. For lists, rows, chips and charts,
     wherever several agents show together.
   - hero: a white ball lit from the top. Its lower half takes the state colour and a soft halo sits
     behind it. For the one agent in focus.
   State shows three ways at once: the eyes (their shape and where they look), the colour, and the
   badge on the top-left shoulder, cut out of the body so it sits on any background.
   Design: docs/superpowers/specs/2026-12-01-agent-presence-design.md */
const STATES: Record<string, string> = {
  working: "#6aa6f0", thinking: "#e8b23a", waiting: "#9d7cf0",
  complete: "#4fd48a", attention: "#e8705a", idle: "#7c8087"
};

const r2 = (n: number) => Math.round(n * 100) / 100;

function rounded(x: number, y: number, w: number, h: number, r: number): string {
  return "M" + r2(x + r) + " " + y + "H" + r2(x + w - r) + "A" + r + " " + r + " 0 0 1 " + r2(x + w) + " " + r2(y + r)
    + "V" + r2(y + h - r) + "A" + r + " " + r + " 0 0 1 " + r2(x + w - r) + " " + r2(y + h) + "H" + r2(x + r)
    + "A" + r + " " + r + " 0 0 1 " + x + " " + r2(y + h - r) + "V" + r2(y + r) + "A" + r + " " + r + " 0 0 1 " + r2(x + r) + " " + y + "Z";
}
/** Centred pill (a circle when w = h). */
const pill = (w: number, h: number) => rounded(-w / 2, -h / 2, w, h, Math.min(w, h) / 2);

/** rot turns each eye; mirrored by default (a frown or a brow), the same way for both when `same`. */
type EyeKind = { d: string; ex: number; ey: number; rot?: number; same?: boolean };
const pair = (k: EyeKind): GazeEye[] => k.ex
  ? [{ex: -k.ex, ey: k.ey, rot: k.rot}, {ex: k.ex, ey: k.ey, rot: k.rot ? (k.same ? k.rot : -k.rot) : 0}]
  : [{ex: 0, ey: k.ey}];

const EYES: Record<string, EyeKind> = {
  capsule:  {d: pill(11.5, 22), ex: .34, ey: .07},
  dot:      {d: pill(12, 12), ex: .34, ey: .05},
  small:    {d: pill(9.5, 9.5), ex: .3, ey: .2},
  round:    {d: pill(16, 16), ex: .38, ey: .05},
  bean:     {d: pill(16.5, 10.5), ex: .38, ey: .05},
  slit:     {d: pill(17, 5.5), ex: .4, ey: .03},
  visor:    {d: pill(50, 11.5), ex: 0, ey: .06},
  single:   {d: pill(13.5, 22), ex: 0, ey: .07},
  block:    {d: rounded(-6.5, -6.5, 13, 13, 3.6), ex: .34, ey: .05},
  // Flat-bottomed half moons read as a smile; flat-topped ones as a lowered lid.
  moon:     {d: "M-8 3.6A8 8.6 0 0 1 8 3.6Z", ex: .38, ey: .04},
  lid:      {d: "M-6.5 -5.5H6.5V0A6.5 6.5 0 0 1 -6.5 0Z", ex: .36, ey: .06},
  tilt:     {d: "M-5.8 0A5.8 9 0 1 0 5.8 0A5.8 9 0 1 0 -5.8 0Z", ex: .34, ey: .08, rot: 14},
  // The agent in focus: two tall pills, set close, a little above the middle.
  pill:     {d: pill(12.5, 25), ex: .3, ey: .1},
  // What a state does to any agent's eyes, whatever its own style.
  dash:     {d: pill(17, 6), ex: .36, ey: .02},
  happy:    {d: pill(10.5, 17), ex: .33, ey: .08, rot: 18, same: true}
};
const MOOD_EYES: Record<string, string> = {attention: "dash", complete: "happy"};
/** Lowered lids: what a face does when it has been poked once too often. */
const GLARE = "M-8 -3.5H8V0A8 6.5 0 0 1 -8 0Z";

/* `shape` used to change the outline. Every agent is a ball now, so it picks the eyes: the
   agent's own look, kept under the ids agents already store. travel is how far the eyes may turn. */
const STYLES: Record<string, { eye: string; travel: number }> = {
  "crown-pebble":      {eye: "capsule", travel: 1},
  "executive-capsule": {eye: "dot", travel: .9},
  "shield":            {eye: "tilt", travel: .85},
  "glass-visor":       {eye: "visor", travel: .62},
  "control-cube":      {eye: "block", travel: .85},
  "low-dome":          {eye: "moon", travel: .9},
  "offset-pebble":     {eye: "bean", travel: .9},
  "rim-capsule":       {eye: "slit", travel: .85},
  "wide-eyed":         {eye: "round", travel: .85},
  "precision-brow":    {eye: "lid", travel: .85},
  "tall-unit":         {eye: "small", travel: .8},
  "soft-asymmetric":   {eye: "single", travel: .8}
};

// The body is a circle of radius 44; the eyes ride a slightly smaller ball inside it.
const BALL = {sx: 40, sy: 40, cx: 50, cy: 50};
// The badge sits on the rim at ten o'clock.
const BADGE = {x: 19, y: 19};

const SHELL = new Map<string, string>(FACE_TINTS.map((t: string[]) => [t[0].toLowerCase(), t[2]]));

/** A tint outside the palette still gets a bright shell: the tint lifted towards white. */
function shellOf(tint: string): string {
  const hit = SHELL.get(tint.toLowerCase());
  if (hit) return hit;
  const h = tint.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return "#5eaefc";
  const n = parseInt(h, 16);
  const mix = (c: number) => Math.round(c + (255 - c) * .55).toString(16).padStart(2, "0");
  return "#" + mix(n >> 16) + mix((n >> 8) & 255) + mix(n & 255);
}

/** The agent's own bright colour (its shell), for outlines and washes that sit beside a face. */
export const agentShell = shellOf;
/** The colour a state shows in: the badge, the lower half of a hero, a card's wash. */
export const stateColor = (state?: string) => STATES[state || ""] || STATES.idle;

type FaceProps = {
  /** The agent's eye style (the ids in FACE_SHAPES). */
  shape?: string;
  state?: string;
  tint?: string;
  size?: number | string;
  /** flat: one of many, in its own colour. hero: the agent in focus. */
  look?: "flat" | "hero";
  /** A hero says hello when it appears. Pass false to keep it still. */
  greet?: boolean;
  /** "upload": the ball opens into a box with a slot, ready to take a file. */
  react?: "upload";
  /** No badge on the shoulder (when something else already sits there, like a count). */
  bare?: boolean;
  /** A hero wears the same two pills whoever it is. Pass true to keep the agent's own eyes (the studio preview). */
  own?: boolean;
  /** Position-only styles placed on the host wrapper. */
  hostStyle?: string | Record<string, string>;
};

const HOST_STYLE_PROPS = new Set(["position", "left", "right", "top", "bottom", "inset", "width", "height", "z-index", "transform"]);

function hostPositionStyle(style: FaceProps["hostStyle"]) {
  const all = css(style);
  if (!all) return undefined;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(all)) {
    if (HOST_STYLE_PROPS.has(k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()))) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

// One hello per agent every so often, however many times its hero mounts.
const greeted = new Map<string, number>();
const GREET_GAP = 45000;

const SPRING = "cubic-bezier(.3,1.4,.5,1)";

/** An agent: a ball with two eyes. Its state shows in the eyes, the colour and the shoulder badge. */
export default function AgentFace(props: FaceProps) {
  const size = Number(props.size) || 40;
  const shape = STYLES[props.shape || ""] ? props.shape! : "crown-pebble";
  const state = STATES[props.state ?? ""] ? props.state! : "idle";
  const tint = props.tint || "#191c1f";
  const hero = props.look === "hero";
  const style = STYLES[shape];
  const kind = EYES[MOOD_EYES[state] || (hero && !props.own ? "pill" : style.eye)];
  const spec: GazeSpec = {...BALL, travel: hero && !props.own ? 1 : style.travel, eyes: pair(kind)};
  const uid = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const body = useRef<SVGGElement>(null);
  const [hello, setHello] = useState(false);
  const sulk = useRef(0);
  useEffect(() => () => window.clearTimeout(sulk.current), []);
  const rest = restOf(state);

  // Faces too small to see (the hidden preload in the shell) stay still.
  useEffect(() => {
    if (!ref.current || size < 12) return;
    return trackFace(ref.current, spec, state, size);
    // spec follows from shape and state alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, state, size]);

  // A change of state gives the body one small pop, so the eye catches it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (size < 20 || calm()) return;
    body.current?.animate([{transform: "scale(1)"}, {transform: "scale(1.09)"}, {transform: "scale(1)"}], {duration: 380, easing: SPRING});
  }, [state, size]);

  // The agent in focus says hello: a ring opens, two hands wave, the body hops.
  useEffect(() => {
    if (!hero || props.greet === false || size < 40 || calm()) return;
    const who = tint + "|" + shape;
    const now = Date.now();
    if (now - (greeted.get(who) || 0) < GREET_GAP) return;
    greeted.set(who, now);
    setHello(true);
    // The eyes join in a frame later, once the face is being tracked.
    const eyes = window.setTimeout(() => ref.current && helloFace(ref.current), 30);
    const t = window.setTimeout(() => setHello(false), HELLO_MS + 60);
    return () => {
      window.clearTimeout(eyes);
      window.clearTimeout(t);
    };
  }, [hero, props.greet, tint, shape, size]);

  // A press: it flinches, and a third quick one leaves it dizzy. The click still reaches what is under it.
  const poke = () => {
    const el = ref.current;
    const g = body.current;
    if (!el || !g || size < 24) return;
    const how = pokeFace(el);
    if (how === "flinch") {
      g.animate(
        [{transform: "scale(1)"}, {transform: "translateY(3px) scale(1.1,.88)"}, {transform: "translateY(-1px) scale(.96,1.05)"}, {transform: "scale(1)"}],
        {duration: 420, easing: SPRING},
      );
    } else if (how === "dizzy") {
      g.animate(
        [{transform: "rotate(0)"}, {transform: "rotate(-9deg)"}, {transform: "rotate(8deg)"}, {transform: "rotate(-6deg)"}, {transform: "rotate(4deg)"}, {transform: "rotate(0)"}],
        {duration: 1400, easing: "ease-in-out"},
      );
      // Once its head clears it is not pleased: lowered lids for a moment, then it lets it go.
      window.clearTimeout(sulk.current);
      sulk.current = window.setTimeout(() => {
        el.dataset.react = "annoyed";
        sulk.current = window.setTimeout(() => delete el.dataset.react, 2000);
      }, 1400);
    }
  };

  const live = state === "working" || state === "thinking";
  const marked = state !== "idle" && !props.bare;
  // A hero at work wears the typing badge; everything else gets a plain dot. Small faces get a
  // relatively bigger one so the state still reads at 20px.
  const typing = hero && live && size >= 36;
  const badgeR = typing ? 14 : size < 28 ? 10.5 : hero ? 9.5 : 8.5;
  const vars = {"--ao-tint": tint, "--ao-shell": shellOf(tint), "--ao-state": STATES[state]} as CSSProperties;
  const id = (k: string) => "ao" + k + uid;

  const solid = size >= 22;
  return (
    <div className="sc-host" data-sc-name="AgentFace" data-look={hero ? "hero" : "flat"} style={hostPositionStyle(props.hostStyle)}>
      <svg ref={ref} data-agent-orb="" data-look={hero ? "hero" : "flat"} data-state={state} data-react={props.react} width={size} height={size} viewBox="0 0 100 100"
        aria-hidden="true" onPointerDown={poke} style={{...vars, display: "block", flex: "none", overflow: "visible"}}>
        <defs>
          {hero && (
            <>
              <linearGradient id={id("b")} x1="0" y1="0" x2="0" y2="1">
                <stop className="ao-s0" offset="0" />
                <stop className="ao-s1" offset=".46" />
                <stop className="ao-s2" offset="1" />
              </linearGradient>
              <radialGradient id={id("h")}>
                <stop className="ao-h0" offset="0" />
                <stop className="ao-h1" offset=".5" />
                <stop className="ao-h2" offset="1" />
              </radialGradient>
              <radialGradient id={id("f")}>
                <stop offset="0" stopColor="#000" stopOpacity=".42" />
                <stop offset="1" stopColor="#000" stopOpacity="0" />
              </radialGradient>
            </>
          )}
          {solid && (
            <>
              {/* A ball, not a disc: light catches it top-left and it turns away into shade bottom-right. */}
              <radialGradient id={id("g")} cx=".34" cy=".26" r=".42">
                <stop offset="0" stopColor="#fff" stopOpacity={hero ? ".95" : ".42"} />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={id("d")} cx=".4" cy=".34" r=".72">
                <stop offset=".62" stopColor="#060a14" stopOpacity="0" />
                <stop offset="1" stopColor="#060a14" stopOpacity={hero ? ".2" : ".26"} />
              </radialGradient>
            </>
          )}
          <mask id={id("m")} maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">
            <rect x="-10" y="-10" width="120" height="120" fill="#fff" />
            {marked && <circle cx={BADGE.x} cy={BADGE.y} r={badgeR + 3.6} fill="#000" />}
          </mask>
        </defs>
        {hero && <circle className="ao-halo" cx="50" cy="56" r="80" fill={"url(#" + id("h") + ")"} />}
        {hero && size >= 30 && <ellipse className="ao-floor" cx="50" cy="97" rx="30" ry="5.5" fill={"url(#" + id("f") + ")"} />}
        {hello && (
          <g className="ao-hello">
            <circle className="ao-ring" cx="50" cy="50" r="50" />
            {/* Two hands come out from behind: one steadies, the other waves from the wrist. */}
            <g className="ao-arm is-l">
              <circle cx="4" cy="66" r="7" style={{fill: "url(#" + id("b") + ")"}} />
            </g>
            <g className="ao-arm is-r">
              <ellipse cx="101" cy="36" rx="8.6" ry="7" transform="rotate(-28 101 36)" style={{fill: "url(#" + id("b") + ")"}} />
            </g>
          </g>
        )}
        <g ref={body} className={hello ? "ao-pop is-hello" : "ao-pop"}>
          <g mask={"url(#" + id("m") + ")"}>
            {/* Inline style, not the attribute: the stylesheet's flat fill would win over an attribute. */}
            <rect className="ao-body" x="6" y="6" width="88" height="88" rx="44" style={hero ? {fill: "url(#" + id("b") + ")"} : undefined} />
            {solid && <rect className="ao-shade" x="6" y="6" width="88" height="88" rx="44" fill={"url(#" + id("d") + ")"} />}
            {solid && <rect className="ao-gloss" x="6" y="6" width="88" height="88" rx="44" fill={"url(#" + id("g") + ")"} />}
            {hero && <circle className="ao-rim" cx="50" cy="50" r="43.4" />}
            {hero && <rect className="ao-slot" x="24" y="16" width="52" height="7.5" rx="3.75" />}
            {spec.eyes.map((e, i) => (
              <g key={i} data-agent-eye="" transform={eyePose(spec, e, rest.x, rest.y)}>
                <path className="ao-eye" d={kind.d} />
                {size >= 24 && <path className="ao-eye-alt" d={GLARE} />}
              </g>
            ))}
          </g>
          {marked && (
            <g className="ao-badge">
              <circle data-agent-light={live && !typing ? "live" : ""} cx={BADGE.x} cy={BADGE.y} r={badgeR} fill={STATES[state]} />
              {typing && [-5.6, 0, 5.6].map((dx, i) => <circle key={i} className="ao-dot" cx={BADGE.x + dx} cy={BADGE.y} r="2.3" style={{animationDelay: i * 140 + "ms"}} />)}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
