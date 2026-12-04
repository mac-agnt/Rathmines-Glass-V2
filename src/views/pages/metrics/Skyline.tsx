import { useEffect, useMemo, useRef, useState } from "react";
import { dayLabel, level, type Grid } from "./model";

/* The contribution graph turned into a skyline: every day is an isometric column
   whose height is its count. Weeks run down to the right, days up to the right.
   Switching to Grid lowers the city into a field of dots; switching back raises
   it again in a wave from the oldest week to today. */

const A = 9; // half a tile's width
const B = 4.5; // half a tile's height (2:1 isometric)
const MAXH = 118;
const SHRINK = 0.78; // gap between columns

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Skyline({ grid, mode, color, unit }: { grid: Grid; mode: "3d" | "grid"; color: string; unit: string }) {
  const cols = grid.weeks.length;
  const rows = 7;
  const [p, setP] = useState(0);
  const pRef = useRef(0);
  const [hov, setHov] = useState<{ c: number; r: number } | null>(null);

  useEffect(() => {
    const to = mode === "3d" ? 1 : 0;
    const from = pRef.current;
    if (still()) {
      pRef.current = to;
      setP(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const dur = 1100;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const v = from + (to - from) * k;
      pRef.current = v;
      setP(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  const ox = rows * A + 14;
  const oy = MAXH + 18;
  const W = (cols + rows) * A + 28;
  const H = oy + (cols + rows) * B + 30;
  const spread = 0.55;
  const span = cols + rows;

  const cells = useMemo(() => {
    const out: { c: number; r: number; v: number | null; l: number; sx: number; sy: number; order: number }[] = [];
    grid.weeks.forEach((col, c) =>
      col.forEach((cell, r) => {
        out.push({ c, r, v: cell.v, l: level(cell.v, grid.max), sx: ox + (c - r) * A, sy: oy + (c + r) * B, order: c + r });
      }),
    );
    return out.sort((x, y) => x.order - y.order || x.c - y.c);
  }, [grid, ox, oy]);

  const top = (l: number) => (l <= 0 ? "var(--track)" : `color-mix(in oklab, ${color} ${[0, 34, 56, 78, 100][l]}%, var(--track))`);
  const face = (l: number, k: number) => `color-mix(in oklab, ${top(l)} ${k}%, #000)`;

  const hovCell = hov ? grid.weeks[hov.c][hov.r] : null;
  const hovPos = hov ? cells.find((x) => x.c === hov.c && x.r === hov.r) : null;

  return (
    <div className="sk" onPointerLeave={() => setHov(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${grid.total} ${unit} as a skyline`}>
        {grid.months
          .filter((m, i, all) => !all[i + 1] || all[i + 1].col - m.col >= 3)
          .map((m) => (
            <text key={m.label + m.col} x={ox + (m.col - rows) * A - 6} y={oy + (m.col + rows) * B + 14} className="sk-month">
              {m.label}
            </text>
          ))}
        {cells.map((x) => {
          if (x.v === null) {
            const cx = x.sx;
            const cy = x.sy + B;
            return <ellipse key={x.c + ":" + x.r} cx={cx} cy={cy} rx={A * 0.42} ry={B * 0.42} className="sk-future" />;
          }
          // Each column rises on its own clock, so the city comes up in a wave.
          const local = Math.max(0, Math.min(1, (p * (1 + spread) - (x.order / span) * spread) / 1));
          const h = Math.max(0, (x.v / grid.max) * MAXH * ease(local));
          const cx = x.sx;
          const cy = x.sy + B;
          const a = A * SHRINK;
          const b = B * SHRINK;
          const T: [number, number] = [cx, cy - b - h];
          const R: [number, number] = [cx + a, cy - h];
          const Bt: [number, number] = [cx, cy + b - h];
          const L: [number, number] = [cx - a, cy - h];
          const pts = (q: [number, number][]) => q.map((v) => v[0].toFixed(2) + "," + v[1].toFixed(2)).join(" ");
          const on = hov && hov.c === x.c && hov.r === x.r;
          const enter = () => setHov({ c: x.c, r: x.r });
          return (
            <g key={x.c + ":" + x.r} onPointerEnter={enter} className={on ? "sk-col is-on" : "sk-col"}>
              {h > 0.6 && (
                <>
                  <polygon points={pts([L, Bt, [Bt[0], Bt[1] + h], [L[0], L[1] + h]])} style={{ fill: face(x.l, 74) }} />
                  <polygon points={pts([Bt, R, [R[0], R[1] + h], [Bt[0], Bt[1] + h]])} style={{ fill: face(x.l, 56) }} />
                </>
              )}
              <polygon points={pts([T, R, Bt, L])} style={{ fill: on ? color : top(x.l), opacity: 0.35 + 0.65 * Math.max(p, 0.02) }} />
              <ellipse cx={cx} cy={cy} rx={a * 0.62} ry={b * 0.62} style={{ fill: on ? color : top(x.l), opacity: 1 - Math.min(1, p * 1.6) }} />
            </g>
          );
        })}
      </svg>
      {hovCell && hovPos && (
        <div className="sk-tip" style={{ left: `${(100 * hovPos.sx) / W}%`, top: `${(100 * (hovPos.sy - (hovCell.v ? (hovCell.v / grid.max) * MAXH * p : 0))) / H}%` }}>
          <b>
            {hovCell.v} {unit}
          </b>
          {dayLabel(hovCell.date)}
        </div>
      )}
    </div>
  );
}
