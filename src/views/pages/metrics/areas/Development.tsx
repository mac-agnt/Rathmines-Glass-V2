import { useMemo, useState, type CSSProperties } from "react";
import { Btn, Card, Chip } from "../../../../components/ui";
import { RingSplit, TrendChart } from "../charts";
import * as M from "../model";
import { MiniLine, UptimeBars, type Day } from "../viz";
import { sum, type AreaProps } from "./types";

const MODULE_OF: Record<string, string> = { "visit escalation": "site-visits" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* Development: a status page for the automations Pulse runs, the modules on a
   release line, and the runs trend. Every automation runs clean in the demo.
   Name one in BROKEN to see the stopped state and its Reconnect button. */
const BROKEN: string[] = [];
export default function Development({ a, color, series }: AreaProps) {
  const fmt = M.fmtFor(a.chartUnit);
  const [open, setOpen] = useState<string | null>(null);
  const [fixed, setFixed] = useState<Record<string, boolean>>({});
  const [installing, setInstalling] = useState<"idle" | "busy" | "done">("idle");

  const autos = useMemo(
    () =>
      (a.rows || []).map(([name, , runs]) => {
        const r = M.rng(a.id + ":auto:" + name);
        const broken = BROKEN.includes(name);
        const days: Day[] = Array.from({ length: 60 }, (_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - (59 - i));
          const s: Day["s"] = broken && (i === 59 || i === 31 || i === 12) ? "bad" : "ok";
          const per = Math.max(1, Math.round((runs / 30) * (0.6 + r() * 0.8)));
          const label = d.getDate() + " " + MONTHS[d.getMonth()];
          return { s, label, note: s === "ok" ? `${per} runs, all clean` : `${per} runs, stopped until reconnected` };
        });
        const bad = days.filter((d) => d.s === "bad").length;
        const warn = days.filter((d) => d.s === "warn").length;
        const success = 100 - (bad * 1.4 + warn * 0.3) / 1.2;
        return {
          name,
          module: MODULE_OF[name] || "core",
          runs,
          days,
          broken,
          success,
          avg: (0.6 + r() * 6).toFixed(1) + "s",
          spark: Array.from({ length: 14 }, () => 0.4 + r() * 0.6),
          recent: Array.from({ length: 5 }, (_, i) => ({
            when: i === 0 ? "Today " + String(8 - i).padStart(2, "0") + ":0" + i : `${i + 1}d ago`,
            took: (0.5 + r() * 7).toFixed(1) + "s",
            ok: !(broken && i === 0),
          })),
        };
      }),
    [a],
  );
  const down = autos.filter((x) => x.broken && !fixed[x.name]);

  const modules = a.table.map((r, i) => ({ name: r[0], version: r[1], adds: r[2], state: r[3], month: [0, 6, 9, 11][i] ?? 11 }));
  const nums = a.split.map((s) => M.parseNum(s[1]));
  const tot = sum(nums) || 1;
  const shades = [color, `color-mix(in oklab, ${color} 62%, var(--track))`, `color-mix(in oklab, ${color} 36%, var(--track))`];
  const rings = a.split.map((s, i) => ({ key: s[0], value: s[1], share: nums[i] / tot, color: shades[i] || "var(--neutral)" }));

  const install = () => {
    setInstalling("busy");
    window.setTimeout(() => setInstalling("done"), 2200);
  };

  return (
    <>
      <Card
        title="Automations"
        meta="Every run is logged with its input and output"
        pad={false}
        className="ma-status"
        style={{ "--i": 0 } as CSSProperties}
        actions={
          down.length ? (
            <Chip tone="warn" dot>
              {down.length} needs attention
            </Chip>
          ) : (
            <Chip tone="ok" dot>
              All running
            </Chip>
          )
        }
      >
        <div className="ma-st-row is-head">
          <span>Automation</span>
          <span>Last 60 days</span>
          <span>Success</span>
          <span>Runs, 30 days</span>
          <span>Avg time</span>
          <span />
        </div>
        {autos.map((x, i) => {
          const isDown = x.broken && !fixed[x.name];
          const isOpen = open === x.name;
          return (
            <div key={x.name} className={isOpen ? "ma-st-item is-open" : "ma-st-item"} style={{ "--i": i } as CSSProperties}>
              <div className="ma-st-row" onClick={() => setOpen(isOpen ? null : x.name)} role="button" tabIndex={0} aria-expanded={isOpen} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen(isOpen ? null : x.name)}>
                <span className="ma-st-name">
                  <i className={isDown ? "ma-pulse is-bad" : "ma-pulse"} />
                  <span>
                    <b>{x.name.replace(/^\w/, (c) => c.toUpperCase())}</b>
                    <small>{x.module}</small>
                  </span>
                </span>
                <UptimeBars days={fixed[x.name] ? x.days.map((d, k) => (k === 59 ? { ...d, s: "ok", note: "Reconnected, back to clean runs" } : d)) : x.days} />
                <span className={x.success < 98.5 ? "ma-num is-warn" : "ma-num"}>{x.success.toFixed(1)}%</span>
                <span className="ma-num">
                  {x.runs}
                  <MiniLine values={x.spark} color={color} w={64} h={18} />
                </span>
                <span className="ma-num">{x.avg}</span>
                <span className="ma-st-act">
                  {isDown ? (
                    <Btn
                      size="sm"
                      variant="primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFixed((f) => ({ ...f, [x.name]: true }));
                      }}
                    >
                      Reconnect
                    </Btn>
                  ) : (
                    <svg className="ma-st-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  )}
                </span>
              </div>
              {isOpen && (
                <div className="ma-st-detail">
                  {x.recent.map((r) => (
                    <div key={r.when}>
                      <Chip tone={r.ok || fixed[x.name] ? "ok" : "bad"} dot>
                        {r.ok || fixed[x.name] ? "Succeeded" : "Failed · invalid_grant"}
                      </Chip>
                      <span>{r.when}</span>
                      <span className="ma-num">{r.took}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </Card>

      <div className="ma-row ma-row-a">
        <Card title="Modules on the release line" meta="What is installed, and what it added to the build" style={{ "--i": 1 } as CSSProperties}>
          <div className="ma-rel">
            {modules.map((m, i) => {
                const avail = /available/i.test(m.state) && installing !== "done";
                return (
                  <div key={m.name} className={avail ? "ma-rel-m is-next" : "ma-rel-m"} style={{ "--i": i } as CSSProperties}>
                    <span className="ma-rel-when">{avail ? "Next" : /available/i.test(m.state) ? "Today" : series.labels[m.month] || ""}</span>
                    <span className="ma-rel-line">
                      <i className="ma-rel-dot" />
                    </span>
                    <div className="ma-rel-card">
                      <b>{m.name}</b>
                      <small>{avail ? m.adds : (m.version === "—" ? "1.0.0" : m.version) + " · " + m.adds}</small>
                      {avail ? (
                        <Btn size="sm" variant="secondary" onClick={install} disabled={installing === "busy"}>
                          {installing === "busy" ? "Installing…" : "Install"}
                        </Btn>
                      ) : (
                        <Chip tone={/always/.test(m.state) ? "accent" : "ok"} dot>
                          {/available/i.test(m.state) ? "installed just now" : m.state}
                        </Chip>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </Card>
        <Card title={a.splitTitle} meta="Share of runs" style={{ "--i": 2 } as CSSProperties}>
          <RingSplit rows={rings} center={fmt(tot)} centerSub="RUNS" />
        </Card>
      </div>

      <div className="ma-sec">
        <h3>Automation runs by month</h3>
        <span>Against the same months last year</span>
      </div>
      <Card style={{ "--i": 3 } as CSSProperties}>
        <TrendChart labels={series.labels} cur={series.cur} prev={series.prev} color={color} fmt={fmt} curLabel="This year" prevLabel="Last year" />
      </Card>
    </>
  );
}
