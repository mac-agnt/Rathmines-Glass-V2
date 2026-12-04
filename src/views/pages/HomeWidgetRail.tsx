import { useId, useState, type CSSProperties, type ReactNode } from "react";
import "../../styles/home.css";
import { Btn, Card, Check, Chip, IconBtn } from "../../components/ui";
import { KPI_DEFS } from "../../logic/data";
import BriefWidget from "./brief/BriefWidget";
import { Ico } from "./work/Ico";
import HomeBots from "./HomeBots";

/* Home's right rail: the flip clock, then the widgets the owner chose (Morning brief,
   Agents, My work, Today's numbers, Site visits, Activity) as cards. Edit adds
   and removes them; every list and handler comes from v. */

type Props = { v: any };

type Task = { id: string; title: string; due: string; late?: boolean; checkOpacity: string; toggle: () => void };
type MiniKpi = { label: string; value: string; delta: string; deltaColor: string };
type Visit = { title: string; when: string; dot: string };
type Event = { who: string; what: string; event: string; when: string; dot: string };
type KpiDef = { label: string; hint: string };

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** "4 WIDGETS" reads as "4 widgets". */
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
/** A page the side rail can open, by its rail key ("Dashboard", "Work", "Activity"...). */
const goTo = (v: any, key: string) => () => {
  const all: { key: string; go: () => void }[] = [...(v.side?.top || []), ...(v.side?.dash || [])];
  all.find((x) => x.key === key)?.go();
};
const KPIS = KPI_DEFS as unknown as Record<string, KpiDef>;
const kpiKey = (label: string) => Object.keys(KPIS).find((k) => KPIS[k].label === label) || label;

/* The same seeded drift Metrics draws for its KPI row (mulberry32 over an FNV hash of
   "spark:" + key), so a number looks the same on Home and on Metrics. */
function sparkFor(key: string, up: boolean, n = 14) {
  let h = 2166136261;
  const seed = "spark:" + key;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let v = 50;
  return Array.from({ length: n }, (_, i) => {
    v += (up ? 1.6 : -1.4) + (r() - 0.5) * 9;
    return i === 0 ? 50 : v;
  });
}

/** Lets a card or row play its way out before the handler removes it. */
function useLeave() {
  const [out, setOut] = useState<Record<string, true>>({});
  const leave = (key: string, run: () => void) => {
    if (out[key]) return;
    setOut((o) => ({ ...o, [key]: true }));
    window.setTimeout(() => {
      run();
      setOut((o) => {
        const n = { ...o };
        delete n[key];
        return n;
      });
    }, still() ? 0 : 200);
  };
  return [out, leave] as const;
}

const Arrow = ({ up }: { up: boolean }) => (
  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={up ? "M7 17 17 7 M8 7h9v9" : "M7 7l10 10 M17 8v9H8"} />
  </svg>
);
const OPEN = "M7 17 17 7 M8 7h9v9";

/* ── small pieces ──────────────────────────────────────────────────────── */

function Remove({ what, on }: { what: string; on: () => void }) {
  return (
    <IconBtn label={"Remove " + what} className="hm-x" onClick={on}>
      <Ico d="x" size={12} sw={2.4} />
    </IconBtn>
  );
}

function OpenPage({ what, on }: { what: string; on: () => void }) {
  return (
    <IconBtn label={"Open " + what} className="hm-x" onClick={on}>
      <Ico d={OPEN} size={13} sw={2.1} />
    </IconBtn>
  );
}

/** Catmull-Rom through the points, as cubic curves. */
function smooth(pts: [number, number][]) {
  let d = "M" + pts[0][0].toFixed(1) + "," + pts[0][1].toFixed(1);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    d += " C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + "," + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1);
    d += " " + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + "," + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1);
    d += " " + p2[0].toFixed(1) + "," + p2[1].toFixed(1);
  }
  return d;
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const id = "hs" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const w = 56;
  const h = 20;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts = values.map((x, i) => [(i * w) / (values.length - 1), 2 + (h - 4) * (1 - (x - lo) / (hi - lo || 1))] as [number, number]);
  const line = smooth(pts);
  return (
    <svg className="hm-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: color, stopOpacity: 0.26 }} />
          <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path className="hm-spark-fill" d={line + ` L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path className="hm-spark-line" d={line} pathLength={1} fill="none" style={{ stroke: color }} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/* ── widgets ───────────────────────────────────────────────────────────── */

type W = { v: any; i: number; edit: boolean; leaving: boolean; remove: () => void };

function WorkWidget({ v, i, edit, leaving, remove }: W) {
  const tasks: Task[] = v.tasks || [];
  const done = tasks.filter((t) => t.checkOpacity === "1").length;
  return (
    <Card
      className={cls("hm-w", edit && "is-edit", leaving && "is-leaving")}
      style={{ "--i": i } as CSSProperties}
      title="My work"
      meta={v.taskSummary}
      actions={edit ? <Remove what="My work" on={remove} /> : <OpenPage what="Work" on={goTo(v, "Work")} />}
    >
      <div className="hm-prog" role="progressbar" aria-label="Tasks done" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={done}>
        <i style={{ transform: `scaleX(${tasks.length ? done / tasks.length : 0})` }} />
      </div>
      {tasks.map((t) => {
        const on = t.checkOpacity === "1";
        return (
          <div key={t.id} className={cls("hm-task", on && "is-done")} onClick={t.toggle}>
            <Check checked={on} onChange={() => t.toggle()} label={(on ? "Mark not done: " : "Mark done: ") + t.title} />
            <span className="hm-task-title" title={t.title}>
              {t.title}
            </span>
            <span className={cls("hm-due", t.late && !on && "is-late")}>{t.due}</span>
          </div>
        );
      })}
    </Card>
  );
}

function KpiWidget({ v, i, edit, leaving, remove }: W) {
  const kpis: MiniKpi[] = v.miniKpis || [];
  const open = goTo(v, "Dashboard");
  return (
    <Card
      className={cls("hm-w", edit && "is-edit", leaving && "is-leaving")}
      style={{ "--i": i } as CSSProperties}
      title="Today's numbers"
      meta="Open one to see it in Metrics"
      actions={edit ? <Remove what="Today's numbers" on={remove} /> : undefined}
    >
      <div className="hm-kpis">
        {kpis.map((k, n) => {
          const key = kpiKey(k.label);
          const up = !/^[−-]/.test(k.delta);
          const good = k.deltaColor === "var(--ok)";
          return (
            <button key={k.label} type="button" className="hm-kpi" style={{ "--i": n } as CSSProperties} onClick={open} aria-label={`${k.label} ${k.value}, ${k.delta}. Open in Metrics`}>
              <span className="hm-kpi-label">{k.label}</span>
              <span className="hm-kpi-value">{k.value}</span>
              <span className="hm-kpi-foot">
                <span className={good ? "hm-delta is-good" : "hm-delta is-bad"}>
                  <Arrow up={up} />
                  {k.delta.replace(/^[+−-]/, "")}
                </span>
                <Spark values={sparkFor(key, up)} color={good ? "var(--accent)" : "var(--bad)"} />
              </span>
              {KPIS[key]?.hint && <span className="hm-kpi-hint">{KPIS[key].hint}</span>}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function VisitsWidget({ v, i, edit, leaving, remove }: W) {
  const visits: Visit[] = v.visitWidget || [];
  const flagged = visits.filter((x) => x.dot === "var(--warn)").length;
  return (
    <Card
      className={cls("hm-w", edit && "is-edit", leaving && "is-leaving")}
      style={{ "--i": i } as CSSProperties}
      title="Site visits this week"
      meta={visits.length + " booked" + (flagged ? " · " + flagged + " needs an installer" : "")}
      actions={edit ? <Remove what="Site visits" on={remove} /> : undefined}
    >
      {visits.map((x) => {
        const [day, ...time] = x.when.split(" ");
        const [what, ...where] = x.title.split(" · ");
        return (
          <div key={x.title} className="hm-visit">
            <span className="hm-when">
              <small>{day}</small>
              <b>{time.join(" ")}</b>
            </span>
            <span className="hm-visit-what">
              <b>{what}</b>
              {where.length > 0 && <small>{where.join(" · ")}</small>}
            </span>
            <i className="hm-visit-dot" style={{ "--c": x.dot } as CSSProperties} aria-label={x.dot === "var(--warn)" ? "Needs an installer" : "Booked"} />
          </div>
        );
      })}
    </Card>
  );
}

function ActivityWidget({ v, i, edit, leaving, remove }: W) {
  const events: Event[] = v.activity || [];
  return (
    <Card
      className={cls("hm-w", edit && "is-edit", leaving && "is-leaving")}
      style={{ "--i": i } as CSSProperties}
      title="Activity"
      meta="Events across the business"
      actions={edit ? <Remove what="Activity" on={remove} /> : <OpenPage what="Activity" on={goTo(v, "Activity")} />}
    >
      <div>
        {events.map((a, n) => (
          <div key={a.event + a.when} className="hm-act" style={{ "--i": n, "--c": a.dot } as CSSProperties}>
            <i className="hm-act-dot" aria-hidden="true" />
            <div>
              <p>
                <b>{a.who}</b> {a.what}
              </p>
              <small>
                <code>{a.event}</code>
                <span aria-hidden="true">·</span>
                <span>{a.when}</span>
              </small>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ── the rail ──────────────────────────────────────────────────────────── */

export default function HomeWidgetRail({ v }: Props) {
  const edit = !!v.widgetEdit;
  const [out, leave] = useLeave();
  const show = v.show || {};
  let n = 0;
  const w = (key: string, remove: () => void) => ({ v, i: n++, edit, leaving: !!out[key], remove: () => leave(key, remove) });
  const parts: ReactNode[] = [];
  if (show.brief) {
    const p = w("brief", v.removeBrief);
    parts.push(<BriefWidget key="brief" v={v} index={p.i} leaving={p.leaving} onRemove={p.remove} />);
  }
  // The inbox slot is the agents widget now: what needs you arrives on the face of the agent that raised it.
  if (show.inbox) parts.push(<HomeBots key="inbox" {...w("inbox", v.removeInbox)} />);
  if (show.work) parts.push(<WorkWidget key="work" {...w("work", v.removeWork)} />);
  if (show.kpi) parts.push(<KpiWidget key="kpi" {...w("kpi", v.removeKpi)} />);
  if (show.visits) parts.push(<VisitsWidget key="visits" {...w("visits", v.removeVisits)} />);
  if (show.activity) parts.push(<ActivityWidget key="activity" {...w("activity", v.removeActivity)} />);

  return (
    <aside className="hm-rail" aria-label="Widgets">
      <div className="hm-railbar">
        <span>{sentence(v.widgetHint)}</span>
        <IconBtn label="Change background" className="hm-x" onClick={v.toggleBgMenu}>
          <Ico d="image" size={14} sw={1.8} />
        </IconBtn>
        <Btn size="sm" variant={edit ? "primary" : "secondary"} aria-pressed={edit} icon={<Ico d={edit ? "check" : "pen"} size={13} sw={edit ? 2.4 : 1.8} />} onClick={v.toggleWidgetEdit}>
          {v.widgetEditLabel}
        </Btn>
      </div>
      {edit && (
        <div className="hm-add">
          <p>Add a widget</p>
          <div>
            {(v.widgetChoices || []).map((c: { label: string; add: () => void }) => (
              <button key={c.label} type="button" className="hm-add-chip" onClick={c.add}>
                <Ico d="plus" size={12} sw={2.4} />
                {c.label}
              </button>
            ))}
            {v.noWidgetChoices && <span>Every widget is on the board.</span>}
          </div>
        </div>
      )}
      {parts}
      {parts.length === 0 && !edit && (
        <Chip>No widgets. Use Edit to add some.</Chip>
      )}
    </aside>
  );
}
