import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Avatar, Btn, Card, Chip } from "../../../../components/ui";
import { RingSplit } from "../charts";
import * as M from "../model";
import { Lollipop, TickGauge } from "../viz";
import { sum, type AreaProps } from "./types";

const CREW = ["Séamus Byrne", "Tom Walsh", "Niamh Cronin"];
const SITES = ["Ó Riain, Glanmire", "Casey Builders", "Fitzgerald Heating", "Kelleher, Cobh", "Murphy, Douglas", "Walsh, Blarney", "Riverside Developments"];
const SLA = 48;

const clock = (h: number) => String(Math.floor(h)).padStart(2, "0") + ":" + (h % 1 >= 0.5 ? "30" : "00");
const left = (hrs: number) => (hrs <= 0 ? `${Math.round(-hrs)}h over` : hrs < 1 ? `${Math.round(hrs * 60)} min` : hrs < 24 ? `${Math.floor(hrs)}h ${Math.round((hrs % 1) * 60)}m` : `${Math.floor(hrs / 24)}d ${Math.round(hrs % 24)}h`);

/* Support: callbacks against target, the next visit up with a live countdown,
   the open queue against its 48-hour promise, and first-visit fix. */
export default function Support({ a, color, series }: AreaProps) {
  const [now, setNow] = useState(() => Date.now());
  const [sent, setSent] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  const causes = a.split.map((s) => s[0]);
  const open = useMemo(() => {
    const r = M.rng(a.id + ":open");
    const start = new Date();
    return Array.from({ length: parseInt(a.metrics[0]?.[1] || "7", 10) || 7 }, (_, i) => {
      const due = start.getTime() + ([0.7, 2.4, 5.5, 20, 30, 41, -3][i % 7] + r()) * 3600000;
      return { id: "cb" + i, site: SITES[i % SITES.length], cause: causes[Math.floor(r() * causes.length)] || "Install fault", who: CREW[i % CREW.length], due };
    }).sort((x, y) => x.due - y.due);
  }, [a]);

  const hrsLeft = (due: number) => (due - now) / 3600000;
  // Visits are booked into working hours, soonest promise first: next slot after now, then every 90 minutes.
  const queue = open.filter((o) => hrsLeft(o.due) > 0);
  const slots = useMemo(() => {
    const d = new Date(now);
    let h = Math.max(8, Math.ceil((d.getHours() + d.getMinutes() / 60 + 0.75) * 2) / 2);
    let day = 0;
    return queue.slice(0, 3).map(() => {
      if (h > 16.5) {
        day += 1;
        h = 8.5;
      }
      const slot = { day, h };
      h += 1.5;
      return slot;
    });
  }, [now, queue.length]); // the queue only changes when a promise passes
  const next = queue[0] || open[0];
  const later = queue.slice(1, 3);
  const inHours = slots[0] ? (slots[0].day * 24 + slots[0].h) - (new Date(now).getHours() + new Date(now).getMinutes() / 60) : 0;
  const nowD = new Date(now);
  const dayFrac = Math.max(0, Math.min(1, (nowD.getHours() + nowD.getMinutes() / 60 - 8) / 10));
  const startH = slots[0]?.h ?? 9;

  const fix = parseFloat(a.metrics[1]?.[1] || "0");
  const nums = a.split.map((s) => M.parseNum(s[1]));
  const tot = sum(nums) || 1;
  const shades = [color, `color-mix(in oklab, ${color} 62%, var(--track))`, `color-mix(in oklab, ${color} 36%, var(--track))`];
  const rings = a.split.map((s, i) => ({ key: s[0], value: s[1], share: nums[i] / tot, color: shades[i] || "var(--neutral)" }));
  const target = a.target ?? 12;
  const under = series.cur.filter((v) => v <= target).length;

  return (
    <>
      <div className="ma-row ma-row-a">
        <Card title="Callbacks against target" meta={a.targetLabel || `Target ${target} a month`} style={{ "--i": 0 } as CSSProperties} actions={<Chip tone={series.cur[series.cur.length - 1] <= target ? "ok" : "warn"} dot>{under} of {series.cur.length} months on target</Chip>}>
          <Lollipop labels={series.labels} values={series.cur} target={target} fmt={(n) => String(Math.round(n))} unit="Callbacks" />
        </Card>

        <Card title="Up next" style={{ "--i": 1 } as CSSProperties} className="ma-next-card">
          <div className="ma-next">
            <div className="ma-next-top">
              <span className="ma-next-pill">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                Up next · {slots[0]?.day ? "tomorrow " + clock(startH) : "in " + left(inHours)}
              </span>
              <Avatar name={next.who} size={34} />
            </div>
            <b className="ma-next-title">{next.cause}</b>
            <span className="ma-next-meta">
              {next.site} · {clock(startH)} to {clock(startH + 1)}
            </span>
            <div className="ma-ticks" aria-hidden="true">
              {Array.from({ length: 40 }, (_, i) => (
                <i key={i} className={i / 40 < dayFrac ? "is-on" : undefined} />
              ))}
            </div>
            <span className="ma-next-foot">Day started 08:00 · {next.who}</span>
          </div>
          {later.map((o, k) => {
            const s = slots[k + 1];
            return (
              <div key={o.id} className="ma-later">
                <b>
                  {s ? clock(s.h) : "–"}
                  {s?.day ? <em>tmrw</em> : null}
                </b>
                <span>
                  <strong>{o.site}</strong>
                  <small>
                    {o.cause} · {o.who.split(" ")[0]}
                  </small>
                </span>
              </div>
            );
          })}
        </Card>
      </div>

      <div className="ma-row ma-row-b is-sla">
        <Card title="First-visit fix" meta="Fixed on the first visit, this month" style={{ "--i": 2 } as CSSProperties} actions={<Chip tone="ok">{a.metrics[1]?.[2]}</Chip>}>
          <TickGauge value={fix / 100} color={color}>
            <b>{a.metrics[1]?.[1]}</b>
            <span>first-visit fix</span>
            <em>{a.metrics[2]?.[1]} warranty cost</em>
          </TickGauge>
        </Card>

        <Card title="Open callbacks" meta={`Each one promised within ${SLA} hours`} pad={false} style={{ "--i": 3 } as CSSProperties}>
          <div className="ma-sla">
            {open.map((o, i) => {
              const h = hrsLeft(o.due);
              const frac = Math.max(0, Math.min(1, h / SLA));
              return (
                <div key={o.id} className={h <= 0 ? "ma-sla-row is-late" : h < 6 ? "ma-sla-row is-soon" : "ma-sla-row"} style={{ "--i": i } as CSSProperties}>
                  <Avatar name={o.who} size={26} />
                  <span className="ma-sla-who">
                    <b>{o.site}</b>
                    <small>{o.cause}</small>
                  </span>
                  <span className="ma-sla-time">
                    <small>{h <= 0 ? left(h) : left(h) + " left"}</small>
                    <i>
                      <b style={{ transform: `scaleX(${frac.toFixed(3)})` }} />
                    </i>
                  </span>
                  {sent[o.id] ? (
                    <Chip tone="ok" dot>
                      Dispatched
                    </Chip>
                  ) : (
                    <Btn size="sm" variant={h <= 0 ? "primary" : "secondary"} onClick={() => setSent((s) => ({ ...s, [o.id]: true }))}>
                      Dispatch
                    </Btn>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <Card title={a.splitTitle} meta="Open callbacks by cause" style={{ "--i": 4 } as CSSProperties}>
          <RingSplit rows={rings} center={String(tot)} centerSub="OPEN" />
        </Card>
      </div>
    </>
  );
}
