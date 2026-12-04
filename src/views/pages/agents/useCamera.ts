import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { Box } from "./orgModel";

/* The org chart's camera. It rests with every agent on screen and gives a little freedom
   from there: lean in (up to REACH times closer), drag to look around, but never zoom out
   past everything and never lose the chart off the edge (SLACK is how far it can be nudged).
   The camera lives in a ref and writes straight to the world's transform, so dragging never
   re-renders React. Drag or two-finger scroll to move, pinch or Ctrl/⌘ + wheel to zoom,
   arrow keys and + / − / 0 when the chart has focus. */

type Cam = { x: number; y: number; s: number };
type Opts = {
  /** Space kept clear at the top and bottom of the viewport (the status pill, the legend). */
  top: number;
  bottom: number;
  /** Called the first time the person moves the canvas themselves. */
  onMove?: () => void;
  /** Called after the camera settles, so wires can re-measure. */
  onSettle?: () => void;
};

const MIN = 0.12;
const MAX = 2;
/** How much closer than "everything on screen" you can get. */
const REACH = 2.2;
/** How far, in pixels, the chart can be nudged away from where it rests. */
const SLACK = 64;
const GRID = 24;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useCamera(vp: RefObject<HTMLDivElement>, world: RefObject<HTMLDivElement>, pct: RefObject<HTMLElement>, opts: Opts) {
  const cam = useRef<Cam>({ x: 0, y: 0, s: 1 });
  const fitted = useRef<"all" | "org" | null>("org");
  const moved = useRef(false);
  /** True from the moment a press turns into a drag until just after it ends. */
  const dragged = useRef(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const anim = useRef(0);
  const settle = useRef(0);

  /** The scale at which the whole chart is on screen, and how far in you can go from there. */
  const limits = useCallback((): [number, number] => {
    const w = world.current;
    const v = vp.current;
    if (!w || !v || !v.clientWidth || !w.offsetWidth) return [MIN, MAX];
    const { top, bottom } = optsRef.current;
    const home = clamp(Math.min((v.clientWidth - 32) / w.offsetWidth, (v.clientHeight - top - bottom) / w.offsetHeight), MIN, 1);
    return [home, Math.min(MAX, Math.max(1, home * REACH))];
  }, [vp, world]);

  /** Keep the chart in the frame: centred when it is smaller than the frame, edge to edge when larger. */
  const bound = useCallback(
    (c: Cam): Cam => {
      const w = world.current;
      const v = vp.current;
      if (!w || !v || !v.clientWidth || !w.offsetWidth) return c;
      const { top, bottom } = optsRef.current;
      const [lo, hi] = limits();
      const s = clamp(c.s, lo, hi);
      const axis = (pos: number, size: number, from: number, to: number) => {
        const room = to - from;
        if (size <= room) {
          const mid = from + (room - size) / 2;
          return clamp(pos, mid - SLACK, mid + SLACK);
        }
        return clamp(pos, to - size - SLACK, from + SLACK);
      };
      return { s, x: axis(c.x, w.offsetWidth * s, 16, v.clientWidth - 16), y: axis(c.y, w.offsetHeight * s, top, v.clientHeight - bottom) };
    },
    [limits, vp, world],
  );

  const apply = useCallback(
    (animate = false) => {
      const w = world.current;
      const v = vp.current;
      if (!w || !v) return;
      cam.current = bound(cam.current);
      const { x, y, s } = cam.current;
      window.clearTimeout(anim.current);
      if (animate && !still()) {
        w.style.transition = "transform .6s cubic-bezier(.2,.8,.2,1)";
        v.style.transition = "background-position .6s cubic-bezier(.2,.8,.2,1),background-size .6s cubic-bezier(.2,.8,.2,1)";
        anim.current = window.setTimeout(() => {
          w.style.transition = "";
          v.style.transition = "";
        }, 640);
      } else {
        w.style.transition = "";
        v.style.transition = "";
      }
      w.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`;
      v.style.backgroundPosition = `${x}px ${y}px`;
      v.style.backgroundSize = `${GRID * s}px ${GRID * s}px`;
      if (pct.current) pct.current.textContent = Math.round(s * 100) + "%";
      window.clearTimeout(settle.current);
      settle.current = window.setTimeout(() => optsRef.current.onSettle?.(), animate ? 660 : 160);
    },
    [vp, world, pct, bound],
  );

  /** Fit everything, or just the org (orchestrator and teams) when orgBottom is given. */
  const fit = useCallback(
    (animate = false, orgBottom?: number) => {
      const w = world.current;
      const v = vp.current;
      if (!w || !v) return;
      const { top, bottom } = optsRef.current;
      const vw = v.clientWidth;
      const vh = v.clientHeight;
      const ww = w.offsetWidth;
      const wh = w.offsetHeight;
      if (!vw || !vh || !ww || !wh) return;
      const avail = vh - top - bottom;
      const s = limits()[0];
      cam.current = { s, x: (vw - ww * s) / 2, y: top + Math.max(0, (avail - wh * s) / 2) };
      fitted.current = orgBottom ? "org" : "all";
      apply(animate);
    },
    [apply, limits, vp, world],
  );

  const zoomAt = useCallback(
    (f: number, x: number, y: number, animate = false) => {
      const c = cam.current;
      const [lo, hi] = limits();
      const ns = clamp(c.s * f, lo, hi);
      const k = ns / c.s;
      cam.current = { s: ns, x: x - (x - c.x) * k, y: y - (y - c.y) * k };
      fitted.current = null;
      apply(animate);
    },
    [apply, limits],
  );

  const zoomBy = useCallback(
    (f: number) => {
      const v = vp.current;
      if (v) zoomAt(f, v.clientWidth / 2, v.clientHeight / 2, true);
    },
    [vp, zoomAt],
  );

  /** Bring a box to the middle of the view (or to midX, in viewport pixels) at a given scale. */
  const focusOn = useCallback(
    (b: Box, scale: number, animate = true, midX?: number) => {
      const v = vp.current;
      if (!v) return;
      const { top, bottom } = optsRef.current;
      const [lo, hi] = limits();
      const s = clamp(scale, lo, hi);
      const midY = top + (v.clientHeight - top - bottom) / 2;
      cam.current = { s, x: (midX ?? v.clientWidth / 2) - (b.x + b.w / 2) * s, y: midY - (b.y + b.h / 2) * s };
      fitted.current = null;
      apply(animate);
    },
    [apply, limits, vp],
  );

  useEffect(() => {
    const v = vp.current;
    if (!v) return;
    const first = () => {
      if (!moved.current) {
        moved.current = true;
        optsRef.current.onMove?.();
      }
    };
    const rect = () => v.getBoundingClientRect();

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = rect();
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.clientHeight : 1;
      // A trackpad pinch sends many small deltas, a mouse wheel a few big ones: cap each step.
      if (e.ctrlKey || e.metaKey) zoomAt(clamp(Math.exp(-e.deltaY * k * 0.01), 0.8, 1.25), e.clientX - r.left, e.clientY - r.top);
      else {
        cam.current = { ...cam.current, x: cam.current.x - e.deltaX * k, y: cam.current.y - e.deltaY * k };
        fitted.current = null;
        apply();
      }
      first();
    };

    const ptrs = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; cx: number; cy: number; on: boolean } | null = null;
    let pinch: { d: number; s: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        drag = { x: e.clientX, y: e.clientY, cx: cam.current.x, cy: cam.current.y, on: false };
        dragged.current = false;
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: cam.current.s };
        drag = null;
      }
    };
    const move = (e: PointerEvent) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const r = rect();
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt((pinch.s * d) / pinch.d / cam.current.s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        dragged.current = true;
        first();
      } else if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.on && Math.abs(dx) + Math.abs(dy) > 4) {
          drag.on = true;
          dragged.current = true;
          v.classList.add("is-panning");
          try {
            v.setPointerCapture(e.pointerId);
          } catch {
            /* the pointer may already be gone */
          }
          first();
        }
        if (drag.on) {
          cam.current = { ...cam.current, x: drag.cx + dx, y: drag.cy + dy };
          fitted.current = null;
          apply();
        }
      }
    };
    const up = (e: PointerEvent) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (!ptrs.size) {
        drag = null;
        v.classList.remove("is-panning");
        // The click that ends a drag must not open whatever it lands on.
        window.setTimeout(() => (dragged.current = false), 0);
      }
    };

    // Safari's trackpad pinch arrives as gesture events rather than ctrl + wheel.
    let gBase = 1;
    const gStart = (e: Event) => {
      e.preventDefault();
      gBase = cam.current.s;
    };
    const gChange = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      const r = rect();
      zoomAt((gBase * g.scale) / cam.current.s, g.clientX - r.left, g.clientY - r.top);
      first();
    };

    const key = (e: KeyboardEvent) => {
      if (e.target !== v || e.metaKey || e.ctrlKey || e.altKey) return;
      const step = 80;
      const pan = (dx: number, dy: number) => {
        cam.current = { ...cam.current, x: cam.current.x + dx, y: cam.current.y + dy };
        fitted.current = null;
        apply(true);
      };
      if (e.key === "ArrowLeft") pan(step, 0);
      else if (e.key === "ArrowRight") pan(-step, 0);
      else if (e.key === "ArrowUp") pan(0, step);
      else if (e.key === "ArrowDown") pan(0, -step);
      else if (e.key === "+" || e.key === "=") zoomBy(1.25);
      else if (e.key === "-" || e.key === "_") zoomBy(0.8);
      else if (e.key === "0") fit(true);
      else return;
      e.preventDefault();
      first();
    };

    v.addEventListener("wheel", wheel, { passive: false });
    v.addEventListener("pointerdown", down);
    v.addEventListener("pointermove", move);
    v.addEventListener("pointerup", up);
    v.addEventListener("pointercancel", up);
    v.addEventListener("gesturestart", gStart as EventListener);
    v.addEventListener("gesturechange", gChange as EventListener);
    v.addEventListener("keydown", key);
    return () => {
      v.removeEventListener("wheel", wheel);
      v.removeEventListener("pointerdown", down);
      v.removeEventListener("pointermove", move);
      v.removeEventListener("pointerup", up);
      v.removeEventListener("pointercancel", up);
      v.removeEventListener("gesturestart", gStart as EventListener);
      v.removeEventListener("gesturechange", gChange as EventListener);
      v.removeEventListener("keydown", key);
      window.clearTimeout(anim.current);
      window.clearTimeout(settle.current);
    };
  }, [apply, fit, vp, zoomAt, zoomBy]);

  return { cam, fitted, dragged, fit, zoomBy, focusOn, apply };
}
