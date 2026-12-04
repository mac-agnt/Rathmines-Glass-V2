import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Seg, TrendChart } from "./charts";
import Skyline from "./Skyline";
import * as M from "./model";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (d: Date) => d.getDate() + " " + MONTHS[d.getMonth()];

/* The activity grid, opened up: the skyline (or flat grid), the weekday rhythm,
   how busy the days were, the weekly line against last year and who did it. */
export default function ActivityDrawer({ aspect, grid, color, onClose }: { aspect: M.Aspect; grid: M.Grid; color: string; onClose: () => void }) {
  const noun = M.nounOf(aspect);
  const [mode, setMode] = useState<"3d" | "grid">("3d");
  const [leaving, setLeaving] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const people = useMemo(() => M.team(aspect, grid.total), [aspect, grid.total]);
  const first = grid.weeks[0][0].date;

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onClose, 220);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const peakDay = grid.rhythm.indexOf(Math.max(...grid.rhythm));
  const rMax = Math.max(...grid.rhythm) || 1;
  const mixMax = Math.max(...grid.mix.map((m) => m.n)) || 1;
  const weekLabels = grid.weeks.map((col, i) => (i % 4 === 0 ? short(col[0].date) : ""));
  const weekTips = grid.weeks.map((col) => "Week of " + short(col[0].date));
  const backlog = grid.weekly[grid.weekly.length - 2] - grid.weeklyLast[grid.weeklyLast.length - 2];

  return (
    <div className={leaving ? "mx-drawer is-leaving" : "mx-drawer"} role="dialog" aria-modal="true" aria-label={noun.grid}>
      <div className="mx-scrim" onClick={close} />
      <aside className="mx-sheet" style={{ "--c": color } as CSSProperties}>
        <header className="mx-sheet-head">
          <div>
            <h2>{noun.grid}</h2>
            <p>
              {aspect.label} · {short(first)} to today
            </p>
          </div>
          <button ref={closeBtn} type="button" className="mx-icon-btn" onClick={close} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12 M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="mx-sheet-tools">
          <Seg
            size="sm"
            label="View"
            value={mode}
            onPick={(id) => setMode(id as "3d" | "grid")}
            items={[
              { id: "3d", label: "3D" },
              { id: "grid", label: "Grid" },
            ]}
          />
          <span className="mx-chip">Last 26 weeks</span>
        </div>

        <div className="mx-sheet-stats">
          <div>
            <span>26-week total</span>
            <b style={{ color }}>
              {grid.total.toLocaleString("en-IE")} <small>{noun.unit}</small>
            </b>
          </div>
          <div>
            <span>Busiest day</span>
            <b>
              {grid.busiest.v} <small>{short(grid.busiest.date)}</small>
            </b>
          </div>
          <div>
            <span>Longest streak</span>
            <b>
              {grid.longest} <small>days</small>
            </b>
          </div>
          <div>
            <span>Current streak</span>
            <b>
              {grid.current} <small>days</small>
            </b>
          </div>
        </div>

        <section className="mx-panel mx-sky-panel">
          <Skyline grid={grid} mode={mode} color={color} unit={noun.unit} />
          <div className="mx-panel-foot">
            <span>Hover a column for the day</span>
            <span className="mx-cg-scale">
              Less
              {[0, 1, 2, 3, 4].map((l) => (
                <i key={l} className="mx-cg-dot" data-l={l} />
              ))}
              More
            </span>
          </div>
        </section>

        <div className="mx-sheet-two">
          <section className="mx-panel">
            <div className="mx-panel-head">
              <h3>Weekday rhythm</h3>
              <span>avg / day</span>
            </div>
            <div className="mx-mini-bars">
              {grid.rhythm.map((n, i) => (
                <div key={M.DAYS[i]}>
                  <span className="mx-mini-val">{n}</span>
                  <span className="mx-mini-track">
                    <i style={{ height: `${(100 * n) / rMax}%`, background: i === peakDay ? color : undefined, animationDelay: i * 40 + "ms" } as CSSProperties} />
                  </span>
                  <span className="mx-mini-label">{M.DAYS[i][0]}</span>
                </div>
              ))}
            </div>
            <p className="mx-panel-note">{M.DAYS[peakDay]}s run busiest; weekends barely register.</p>
          </section>
          <section className="mx-panel">
            <div className="mx-panel-head">
              <h3>Busy days</h3>
              <span className="mx-chip mx-chip-accent">Median {grid.median}/day</span>
            </div>
            <div className="mx-mini-bars">
              {grid.mix.map((m, i) => (
                <div key={m.label}>
                  <span className="mx-mini-val">{m.n}</span>
                  <span className="mx-mini-track">
                    <i style={{ height: `${(100 * m.n) / mixMax}%`, animationDelay: i * 40 + "ms" } as CSSProperties} />
                  </span>
                  <span className="mx-mini-label">{m.label}</span>
                </div>
              ))}
            </div>
            <p className="mx-panel-note">Days by how many {noun.unit} they saw.</p>
          </section>
        </div>

        <section className="mx-panel">
          <div className="mx-panel-head">
            <h3>Weekly {noun.unit}</h3>
            <span className={backlog >= 0 ? "mx-chip mx-chip-accent" : "mx-chip mx-chip-bad"}>
              {(backlog >= 0 ? "+" : "−") + Math.abs(backlog)} on last year
            </span>
          </div>
          <TrendChart
            labels={weekLabels}
            tips={weekTips}
            cur={grid.weekly.slice(0, -1)}
            prev={grid.weeklyLast.slice(0, -1)}
            color={color}
            fmt={(n) => Math.round(n).toLocaleString("en-IE")}
            curLabel="This year"
            prevLabel="Last year"
            height={170}
          />
        </section>

        <section className="mx-panel">
          <div className="mx-panel-head">
            <h3>Who did the work</h3>
            <span>
              {people.length} people
            </span>
          </div>
          <div className="mx-team">
            <div className="mx-team-row is-head">
              <span>Person</span>
              <span>Done</span>
              <span>On time</span>
              <span>Pace</span>
              <span>Last 8 wks</span>
            </div>
            {people.map((p, i) => (
              <div key={p.name} className="mx-team-row" style={{ "--i": i } as CSSProperties}>
                <span className="mx-team-who">
                  <span className="mx-av" style={{ background: p.color }}>
                    {M.initials(p.name)}
                  </span>
                  <span>
                    <b>{p.name}</b>
                    <small>{p.role}</small>
                  </span>
                </span>
                <span className="mx-num">{p.done.toLocaleString("en-IE")}</span>
                <span className={p.onTime < 88 ? "mx-num is-bad" : "mx-num"}>{p.onTime}%</span>
                <span className="mx-num">{p.pace}</span>
                <span className="mx-team-bars">
                  {p.bars.map((b, k) => (
                    <i key={k} style={{ height: `${Math.round(b * 100)}%`, background: k === p.bars.length - 1 ? color : undefined }} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
