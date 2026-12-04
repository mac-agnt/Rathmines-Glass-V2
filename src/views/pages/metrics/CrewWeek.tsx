import { useRef, useState, type CSSProperties } from "react";
import "../../../styles/crew-week.css";
import { Btn } from "../../../components/ui";
import type { Job, Lane } from "./viz";

const hhmm = (h: number) => String(Math.floor(h)).padStart(2, "0") + ":" + (h % 1 ? "30" : "00");
// "Ó Riain, Glanmire" → "Ó Riain", "Casey Builders" → "Casey": what fits in a narrow day.
const short = (client: string) => (client.includes(",") ? client.split(",")[0] : client.split(" ")[0]);
const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .join("");

/* Week view of "This week on the road": each crew's jobs day by day, in time order and
   labelled with the time and the client, so the week reads without hovering. Work already
   done steps back, the job on now is marked, and unassigned work keeps its Assign button.
   Colour is the yard (the legend above the card); text stays on the text tokens. The Today
   view stays on Gantt's hour scale. */
export function CrewWeek({ lanes, jobs, days, nowDay, nowHour, live, onAssign }: {
  lanes: Lane[];
  jobs: Job[];
  days: { label: string; date: string }[];
  nowDay: number;
  nowHour: number;
  /** false at the weekend: nothing is on, so nothing steps back */
  live: boolean;
  onAssign: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ job: Job; x: number; y: number } | null>(null);
  const status = (j: Job): "done" | "now" | undefined => {
    if (!live) return undefined;
    if (j.day < nowDay || (j.day === nowDay && j.start + j.dur <= nowHour)) return "done";
    if (j.day === nowDay && j.start <= nowHour) return "now";
    return undefined;
  };
  const show = (job: Job, el: HTMLElement) => {
    const b = box.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (b) setTip({ job, x: r.left - b.left + r.width / 2, y: r.top - b.top });
  };

  return (
    <div className="cw-scroll">
      <div ref={box} className="cw" style={{ "--days": days.length } as CSSProperties} onPointerLeave={() => setTip(null)}>
        <div className="cw-row is-head">
          <span />
          {days.map((d, i) => (
            <span key={d.label} className="cw-day" data-today={i === nowDay || undefined}>
              <b>{d.label}</b>
              {d.date}
            </span>
          ))}
        </div>

        {lanes.map((l, li) => (
          <div key={l.key} className="cw-row" data-open={l.open || undefined} style={{ "--i": li } as CSSProperties}>
            <div className="cw-who">
              <span className="ma-lead-av" style={l.open ? undefined : { background: l.color }}>
                {l.open ? "?" : initials(l.name)}
              </span>
              <span>
                <b>{l.name}</b>
                {/* "Ballincollig · 28h booked": the yard part drops first when the column is narrow */}
                <small>
                  {l.role.split(" · ").map((part) => (
                    <span key={part}>{part}</span>
                  ))}
                </small>
              </span>
            </div>
            {days.map((d, di) => (
              <div key={d.label} className="cw-cell" data-today={di === nowDay || undefined}>
                {jobs
                  .filter((j) => j.lane === l.key && j.day === di)
                  .sort((x, y) => x.start - y.start)
                  .map((j) =>
                    l.open ? (
                      <div key={j.id} className="cw-open">
                        <b>{j.title}</b>
                        <small>
                          {hhmm(j.start)} · {j.client}
                        </small>
                        <Btn variant="primary" size="sm" onClick={() => onAssign(j.id)}>
                          Assign
                        </Btn>
                      </div>
                    ) : (
                      <div
                        key={j.id}
                        className="cw-job"
                        data-status={status(j)}
                        style={{ "--lc": j.locColor } as CSSProperties}
                        onPointerEnter={(e) => show(j, e.currentTarget)}
                      >
                        <i aria-hidden="true" />
                        <time>{status(j) === "now" ? "Now" : hhmm(j.start)}</time>
                        <span className="cw-name">{j.client}</span>
                        <span className="cw-name is-short">{short(j.client)}</span>
                      </div>
                    ),
                  )}
              </div>
            ))}
          </div>
        ))}

        {tip && (
          <div className="mx-tip ma-g-tip" style={{ left: tip.x, top: tip.y }}>
            <div className="mx-tip-head">{tip.job.title}</div>
            <div className="mx-tip-row">
              <span>{tip.job.client}</span>
            </div>
            <div className="mx-tip-row">
              <i style={{ background: tip.job.locColor }} />
              <span>{tip.job.loc}</span>
              <b>
                {hhmm(tip.job.start)} · {tip.job.dur}h
              </b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
