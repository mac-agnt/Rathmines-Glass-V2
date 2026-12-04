import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import "../styles/insight.css";

/* What an agent hands back when it answers with numbers: figures that draw themselves in.
   A value string decides its own picture: a share gets a ring, "7 of 11" gets eleven dots,
   a number counts up. Nothing is invented; every mark comes from the value on the row.
   Used by Home's answers, the agent chat and the Helios dock.
   Design: docs/superpowers/specs/2026-12-01-agent-presence-design.md */

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Figure =
  | { kind: "percent"; n: number; decimals: number; text: string }
  | { kind: "fraction"; a: number; b: number; text: string }
  | { kind: "number"; n: number; prefix: string; suffix: string; decimals: number; commas: boolean; text: string }
  | { kind: "text"; text: string };

const PCT = /^(\d+(?:\.(\d+))?)\s*%$/;
const FRAC = /^(\d+)\s*(?:of|\/)\s*(\d+)$/i;
const NUM = /^([+−-]?[€$£]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*([a-zA-Z]{0,4})$/;

/** Reads a value the way a person would: a share, a part of a whole, an amount, or just words. */
export function readFigure(raw: string): Figure {
  const text = String(raw ?? "").trim();
  let m = text.match(PCT);
  if (m) return { kind: "percent", n: parseFloat(m[1]), decimals: (m[2] || "").length, text };
  m = text.match(FRAC);
  if (m && +m[2] > 0) return { kind: "fraction", a: +m[1], b: +m[2], text };
  m = text.match(NUM);
  if (m) {
    const whole = m[2].replace(/,/g, "");
    return { kind: "number", n: parseFloat(whole + (m[3] ? "." + m[3] : "")), prefix: m[1], suffix: m[4] || "", decimals: (m[3] || "").length, commas: m[2].includes(","), text };
  }
  return { kind: "text", text };
}

/** A sentence that opens with a figure ("€41.2k past 60 days") split into the figure and the rest. */
export function leadFigure(lead: string): { figure: Figure; rest: string } | null {
  const m = String(lead ?? "").trim().match(/^(\S+(?:\s+of\s+\d+)?)\s+(.*)$/i);
  if (!m) return null;
  const figure = readFigure(m[1]);
  return figure.kind === "text" ? null : { figure, rest: m[2] };
}

const fmt = (f: Extract<Figure, { kind: "number" | "percent" }>, n: number) => {
  const body = f.kind === "number" && f.commas ? n.toLocaleString("en-IE", { minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals }) : n.toFixed(f.decimals);
  return f.kind === "percent" ? body + "%" : f.prefix + body + f.suffix;
};

/** A figure that counts up to its value the first time it is shown. `play` false shows it settled. */
export function CountUp({ figure, play = true, delay = 0, className }: { figure: Figure; play?: boolean; delay?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const moves = figure.kind === "number" || figure.kind === "percent";
  useEffect(() => {
    const el = ref.current;
    if (!el || !moves || !play || calm()) return;
    const f = figure as Extract<Figure, { kind: "number" | "percent" }>;
    let raf = 0;
    let start = 0;
    const DUR = 820;
    el.textContent = fmt(f, 0);
    const step = (now: number) => {
      if (!start) start = now + delay;
      const t = Math.max(0, Math.min(1, (now - start) / DUR));
      el.textContent = fmt(f, f.n * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(step);
      else el.textContent = f.text;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = f.text;
    };
    // The text is the figure's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [figure.text, play]);
  return (
    <span ref={ref} className={className} aria-label={figure.text}>
      {figure.text}
    </span>
  );
}

const R = 15;
const C = 2 * Math.PI * R;

/** A share of a whole as a ring that draws itself. */
function Ring({ pct, i }: { pct: number; i: number }) {
  const v = Math.max(0, Math.min(100, pct)) / 100;
  return (
    <svg className="in-ring" width="38" height="38" viewBox="0 0 38 38" aria-hidden="true" style={{ "--c": C, "--to": C * (1 - v), "--i": i } as CSSProperties}>
      <circle cx="19" cy="19" r={R} className="in-ring-track" />
      <circle cx="19" cy="19" r={R} className="in-ring-fill" strokeDasharray={C} transform="rotate(-90 19 19)" />
    </svg>
  );
}

/** A part of a whole as one dot each: the part lit, the rest quiet. */
function Dots({ a, b, i }: { a: number; b: number; i: number }) {
  const n = Math.min(b, 24);
  const lit = Math.round((a / b) * n);
  return (
    <span className="in-dots" aria-hidden="true" style={{ "--i": i } as CSSProperties}>
      {Array.from({ length: n }, (_, k) => (
        <i key={k} className={k < lit ? "is-on" : undefined} style={{ "--k": k } as CSSProperties} />
      ))}
    </span>
  );
}

const WORRY = /\b(late|overdue|over|past|failed|unpaid|risk|open|missing|expired)\b/i;
export type Tone = "plain" | "bad";
/** A label that names a problem turns its figure red. */
export const toneOfLabel = (label: string): Tone => (WORRY.test(label) ? "bad" : "plain");

export type Tile = { label: string; value: string; tone?: Tone };

/** A handful of figures an answer rests on, side by side: each with the picture its value asks for. */
export function InsightTiles({ title, caption, source, items, play = true, className }: {
  title?: string; caption?: string; source?: string; items: Tile[]; play?: boolean; className?: string;
}) {
  return (
    <section className={cls("in-card", play && "is-fresh", className)} aria-label={title || "Figures"}>
      {(title || source) && (
        <header className="in-head">
          <span className="in-title">
            {title && <b>{title}</b>}
            {caption && <span>{caption}</span>}
          </span>
          {source && (
            <span className="in-src" title={"Read with " + source}>
              <i aria-hidden="true" />
              {source}
            </span>
          )}
        </header>
      )}
      <div className="in-tiles" style={{ "--n": items.length } as CSSProperties}>
        {items.map((it, i) => {
          const f = readFigure(it.value);
          const tone = it.tone || toneOfLabel(it.label);
          return (
            <div key={it.label + i} className={cls("in-tile", "is-" + tone, "is-" + f.kind)} style={{ "--i": i } as CSSProperties}>
              <div className="in-fig">
                {f.kind === "percent" && <Ring pct={f.n} i={i} />}
                <CountUp figure={f} play={play} delay={120 + i * 90} className="in-num" />
              </div>
              {f.kind === "fraction" && <Dots a={f.a} b={f.b} i={i} />}
              <span className="in-label">{it.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export type InsightRow = {
  title: string;
  /** The line under the title. */
  note?: string;
  /** What to pull out on the right: "€8,410", "11", "38%". */
  figure?: string;
  /** The few words that give the figure its meaning: "over", "tasks late". */
  unit?: string;
  tone?: Tone;
  icon?: ReactNode;
  action?: ReactNode;
};

/** One row per thing: what it is on the left, the figure that matters on the right, one action. */
export function InsightList({ rows, play = true, className }: { rows: InsightRow[]; play?: boolean; className?: string }) {
  return (
    <div className={cls("in-card in-list", play && "is-fresh", className)}>
      {rows.map((r, i) => {
        const f = r.figure ? readFigure(r.figure) : null;
        return (
          <div key={r.title + i} className={cls("in-row", r.tone === "bad" && "is-bad")} style={{ "--i": i } as CSSProperties}>
            {r.icon && <span className="in-row-ico">{r.icon}</span>}
            <span className="in-row-main">
              <b>{r.title}</b>
              {r.note && <small>{r.note}</small>}
            </span>
            {f && (
              <span className="in-row-fig">
                <CountUp figure={f} play={play} delay={140 + i * 90} className="in-row-num" />
                {r.unit && <small>{r.unit}</small>}
              </span>
            )}
            {r.action}
          </div>
        );
      })}
    </div>
  );
}
