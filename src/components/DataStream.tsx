import { useEffect, useRef } from "react";

/* The stream between a connector's two tiles: lines of code leaving the tool and running into the
   company, drawn the way water runs through a narrowing. The lines fan out of the first tile, draw
   together into one bright strand, speed up through it and open out again into the second tile.
   They ripple as they go and never cross.

   One canvas per stream, one shared frame loop for all of them, and only the streams on screen are
   drawn. Glyphs are stamped from a small pre-drawn sheet, so a frame is a few hundred image copies.
   The colour is the canvas's own CSS `color` and the face its `font-family`, so it follows the
   theme. Under reduced motion it draws once and holds still. */

const CHARS = "0123456789ABCDEF0123456789ABCDEFabcdef;+/=:";
const PX = 7.5; // glyph size
const STEP = 5.1; // gap between glyphs where the stream is widest
const LINES = 15;
const BOOST = 0.9; // how much faster the middle runs than the ends
const TABLE = 240;

/* Water speeds up where the pipe narrows. U[j] is where a glyph is (from -1 at the first tile to 1
   at the second) after a share j / TABLE of its journey; SPAN is the journey's length in half-widths. */
/* The stream's outline: a cone from each tile with a rounded point where they meet, like an hourglass. */
const TIP = 0.11;
const profile = (u: number) => (Math.sqrt(u * u + TIP * TIP) - TIP) / (Math.sqrt(1 + TIP * TIP) - TIP); // 0 at the narrowest point, 1 at the tiles
const speedAt = (u: number) => 1 + BOOST * Math.pow(1 - profile(u), 2);
const { U, SPAN } = (() => {
  const n = 2000;
  const acc = new Float32Array(n + 1);
  for (let i = 1; i <= n; i++) acc[i] = acc[i - 1] + 2 / n / speedAt(-1 + ((i - 0.5) / n) * 2);
  const table = new Float32Array(TABLE + 1);
  let k = 0;
  for (let j = 0; j <= TABLE; j++) {
    const want = (j / TABLE) * acc[n];
    while (k < n && acc[k + 1] < want) k++;
    const f = acc[k + 1] > acc[k] ? (want - acc[k]) / (acc[k + 1] - acc[k]) : 0;
    table[j] = -1 + ((k + Math.min(1, Math.max(0, f))) / n) * 2;
  }
  return { U: table, SPAN: acc[n] };
})();

const mix = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
};
const seedOf = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Sheet = { img: HTMLCanvasElement; cw: number; ch: number };
const sheets = new Map<string, Sheet>();
/** Every glyph drawn once, in the stream's colour, at the screen's own density. */
function sheetFor(font: string, color: string, dpr: number): Sheet {
  const key = font + "|" + color + "|" + dpr;
  const hit = sheets.get(key);
  if (hit) return hit;
  const cw = Math.ceil(PX * 0.8 * dpr);
  const ch = Math.ceil(PX * 1.35 * dpr);
  const img = document.createElement("canvas");
  img.width = cw * CHARS.length;
  img.height = ch;
  const g = img.getContext("2d");
  if (g) {
    g.font = `500 ${PX * dpr}px ${font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillStyle = color; // a colour the canvas cannot read leaves it white
    for (let i = 0; i < CHARS.length; i++) g.fillText(CHARS[i], cw * (i + 0.5), ch / 2 + dpr * 0.3);
  }
  const made = { img, cw, ch };
  sheets.set(key, made);
  return made;
}
// The sheet drawn before the mono face arrived used a fallback: draw it again once fonts are in.
if (typeof document !== "undefined" && document.fonts?.ready) void document.fonts.ready.then(() => sheets.clear());

type Stream = {
  el: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  seed: number;
  from: number;
  to: number;
  w: number;
  h: number;
  dpr: number;
  seen: boolean;
  color: string;
  font: string;
  frame: number;
};

function look(s: Stream) {
  const cs = getComputedStyle(s.el);
  s.color = cs.color || "#fff";
  s.font = cs.fontFamily || "ui-monospace, monospace";
}

/** Match the canvas to its box and to the screen's density (which follows the app's scale). */
function fit(s: Stream) {
  s.dpr = Math.min(3, window.devicePixelRatio || 1);
  s.w = s.el.clientWidth;
  s.h = s.el.clientHeight;
  s.el.width = Math.round(s.w * s.dpr);
  s.el.height = Math.round(s.h * s.dpr);
}

function draw(s: Stream, t: number) {
  if (s.frame++ % 90 === 0) {
    look(s);
    if (Math.min(3, window.devicePixelRatio || 1) !== s.dpr) fit(s);
  }
  const { ctx, w, h, dpr } = s;
  if (w < 40 || h < 20) return;
  const sheet = sheetFor(s.font, s.color, dpr);
  const x0 = w * s.from;
  const x1 = w * s.to;
  const half = (x1 - x0) / 2;
  const xc = (x0 + x1) / 2;
  const phase = (s.seed % 628) / 100;
  const yc = h / 2 + Math.sin(t * 0.55 + phase) * 1.1; // the strand drifts a little, like a current
  const fan = Math.min(h * 0.34, 46); // half the stream's height where it meets a tile
  const neck = 2.4; // and at its narrowest
  const reach = half * SPAN; // a glyph's journey, in pixels at fan speed
  const edge = Math.min(0.45, 33 / half); // where a tile's edge falls

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, s.el.width, s.el.height);
  ctx.globalCompositeOperation = "lighter"; // where lines pile up, they glow

  for (let i = 0; i < LINES; i++) {
    const r = (i / (LINES - 1)) * 2 - 1; // -1 the top line, 1 the bottom
    const inner = 1 - Math.abs(r);
    const pace = 15 + 10 * inner + (mix(s.seed, i) % 60) / 10; // the middle of a current runs quickest
    const strength = 0.3 + 0.55 * inner;
    const sway = (mix(s.seed, i + 40) % 628) / 100;
    const travelled = t * pace + (mix(s.seed, i + 80) % 4096);
    const newest = Math.floor(travelled / STEP);
    // The line at one place along the stream: its fan, plus a ripple that runs downstream.
    const yAt = (u: number) => {
      const p = profile(u);
      return yc + r * (neck + (fan - neck) * p) + Math.sin(u * 5.4 - t * 1.6 + sway) * 2.3 * p * (1 - 0.4 * p) + Math.sin(u * 11 - t * 2.3 + sway * 2) * 0.6 * p;
    };
    for (let k = 0, q = travelled - newest * STEP; q <= reach; k++, q += STEP) {
      const at = (q / reach) * TABLE;
      const j = Math.min(TABLE - 1, Math.floor(at));
      const u = U[j] + (U[j + 1] - U[j]) * (at - j);
      const depth = 1 - Math.abs(u); // 0 behind a tile, 1 in the neck
      const clear = Math.min(1, Math.max(0, (depth - edge * 0.55) / 0.42));
      const shimmer = 0.78 + 0.22 * Math.sin(q * 0.06 - t * 2.2 + i * 0.9);
      const crowd = 0.5 + 0.5 * Math.min(1, profile(u) * 3.2); // lines pile up in the neck: ease each one off there
      const alpha = strength * (0.16 + 0.84 * clear * clear * (3 - 2 * clear)) * shimmer * crowd;
      if (alpha < 0.02) continue;
      const x = xc + half * u;
      const y = yAt(u);
      const slope = (yAt(u + 0.012) - yAt(u - 0.012)) / (0.024 * half);
      const cos = 1 / Math.sqrt(1 + slope * slope);
      const sin = slope * cos;
      const glyph = mix(s.seed + i * 131, newest - k) % CHARS.length;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
      ctx.drawImage(sheet.img, glyph * sheet.cw, 0, sheet.cw, sheet.ch, -sheet.cw / 2, -sheet.ch / 2, sheet.cw, sheet.ch);
    }
  }
  ctx.globalAlpha = 1;
}

const streams = new Set<Stream>();
let raf = 0;
function tick(now: number) {
  raf = 0;
  let any = false;
  streams.forEach((s) => {
    if (!s.seen) return;
    draw(s, now / 1000);
    any = true;
  });
  if (any) raf = requestAnimationFrame(tick);
}
const wake = () => {
  if (!raf && !calm()) raf = requestAnimationFrame(tick);
};

/** Code flowing from one tile to the other. `from` and `to` are the tiles' centres, as shares of the width. */
export default function DataStream({ seed, from = 0.26, to = 0.74, className }: { seed: string; from?: number; to?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const s: Stream = { el, ctx, seed: seedOf(seed), from, to, w: 0, h: 0, dpr: 1, seen: false, color: "#fff", font: "monospace", frame: 0 };
    const size = () => {
      fit(s);
      if (calm()) draw(s, 0);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    const io = new IntersectionObserver(
      ([entry]) => {
        s.seen = entry.isIntersecting;
        if (s.seen) wake();
      },
      { rootMargin: "120px" },
    );
    io.observe(el);
    size();
    streams.add(s);
    return () => {
      streams.delete(s);
      ro.disconnect();
      io.disconnect();
    };
  }, [seed, from, to]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
