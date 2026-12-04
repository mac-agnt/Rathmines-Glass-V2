import { useMemo, useState, type CSSProperties } from "react";
import { Card, Chip, IconBtn, Seg } from "../../../../components/ui";
import { ContribGrid, StackedCols } from "../charts";
import * as M from "../model";
import { DepotMap, Gantt, type Depot, type Job, type Lane, type Site } from "../viz";
import { CrewWeek } from "../CrewWeek";
import { LOC_COLORS, type AreaProps } from "./types";
import { PLACES, SITES } from "../../../../components/geo";

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WORK = ["Boiler service", "Heat pump install", "Pre-install survey", "Radiator swap", "Commissioning", "Leak repair"];
const CLIENTS = ["Casey Builders", "Dunne & Sons", "Fitzgerald Heating", "Riverside Developments", "Ó Riain, Glanmire", "Kelleher, Cobh", "Murphy, Douglas", "Walsh, Blarney"];
// Where the yards and this week's sites really are: GEO in data.js, re-skinned per client.
const HOME: [number, number] = [51.9, -8.47];

/* Operations: who is where this week, the yards and the vans on the road, and
   jobs by month. Unassigned work sits in its own lane with an Assign button. */
export default function Operations({ a, color, grid, openDrawer }: AreaProps) {
  const noun = M.nounOf(a);
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState("week");
  const locs = a.legend || ["Head office"];
  const locColor = (l: string) => LOC_COLORS[Math.max(0, locs.indexOf(l))] || "var(--neutral)";
  const locOf = (s: string) => locs.find((l) => l.toLowerCase().startsWith(s.toLowerCase().split(" ")[0])) || locs[0];

  const today = new Date();
  const dow = Math.min(4, (today.getDay() + 6) % 7);
  const weekday = today.getDay() !== 0 && today.getDay() !== 6;
  const nowHour = weekday ? today.getHours() + today.getMinutes() / 60 : 18;
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = DAY.map((d, i) => {
    const x = new Date(monday);
    x.setDate(monday.getDate() + i);
    return { label: d, date: x.getDate() + " " + MONTHS[x.getMonth()] };
  });

  const crew = a.table.filter((r) => !/unassigned/i.test(r[0]));
  const { baseJobs, lanes0 } = useMemo(() => {
    const jobs: Job[] = [];
    crew.forEach((r, li) => {
      const rnd = M.rng(a.id + ":crew:" + r[0]);
      const home = locOf(r[3]);
      DAY.forEach((_, d) => {
        let h = 8 + Math.round(rnd() * 2) / 2;
        const count = 2 + Math.floor(rnd() * 2);
        for (let k = 0; k < count && h < 16.5; k++) {
          const dur = [1, 1.5, 2, 2.5, 3][Math.floor(rnd() * 5)];
          const loc = rnd() < 0.72 ? home : locs[Math.floor(rnd() * locs.length)];
          jobs.push({ id: `${li}-${d}-${k}`, lane: r[0], day: d, start: h, dur: Math.min(dur, 18 - h), title: WORK[Math.floor(rnd() * WORK.length)], client: CLIENTS[Math.floor(rnd() * CLIENTS.length)], loc, locColor: locColor(loc) });
          h += dur + 0.5 + Math.round(rnd()) / 2;
        }
      });
    });
    const open: Job[] = [
      { id: "u-1", lane: "Unassigned", day: Math.min(4, dow + 1), start: 9, dur: 2, title: "Site visit", client: "Ballincollig depot", loc: locOf("Ballincollig"), locColor: locColor(locOf("Ballincollig")) },
      { id: "u-2", lane: "Unassigned", day: Math.min(4, dow + 2), start: 14, dur: 1.5, title: "Pre-install survey", client: "Ó Riain, Glanmire", loc: locOf("Head"), locColor: locColor(locOf("Head")) },
    ];
    return { baseJobs: jobs.concat(open), lanes0: crew.map((r) => r[0]) };
  }, [a]); // crew, locs and dow all derive from a and today

  const jobs = baseJobs.map((j) => (moved[j.id] ? { ...j, lane: moved[j.id] } : j));
  const hours = (lane: string) => jobs.filter((j) => j.lane === lane).reduce((t, j) => t + j.dur, 0);
  const lanes: Lane[] = lanes0
    .map((name): Lane => {
      const r = crew.find((x) => x[0] === name)!;
      // The avatar wears the home yard's colour, so it matches the legend and most of their jobs.
      const home = locOf(r[3]);
      return { key: name, name, role: `${home.replace(/ (depot|yard)$/i, "")} · ${Math.round(hours(name))}h booked`, color: locColor(home), load: hours(name) / 50 };
    })
    .concat(jobs.some((j) => j.lane === "Unassigned") ? [{ key: "Unassigned", name: "Unassigned", role: "Needs a crew", color: "var(--surface-2)", load: 0, open: true }] : []);

  const assign = (id: string) => {
    const job = jobs.find((j) => j.id === id);
    if (!job) return;
    const fits = (lane: string) => !jobs.some((j) => j.lane === lane && j.day === job.day && j.start < job.start + job.dur && job.start < j.start + j.dur);
    const pick = lanes0.slice().sort((x, y) => hours(x) - hours(y)).find(fits) || lanes0[0];
    setMoved((m) => ({ ...m, [id]: pick }));
  };

  const depots: Depot[] = locs.map((l) => ({ key: l, name: l.replace(" depot", "").replace(" yard", ""), at: PLACES[l] || HOME, jobs: jobs.filter((j) => j.loc === l).length, color: locColor(l) }));
  const sites: Site[] = useMemo(() => locs.flatMap((l) => (SITES[l] || []).map((s) => ({ name: s.name, at: s.at, depot: l, van: s.van }))), [locs]);

  const unassigned = jobs.filter((j) => j.lane === "Unassigned").length;

  return (
    <>
      <Card
        title="This week on the road"
        meta={`${jobs.length - unassigned} jobs booked across ${lanes0.length} crews${unassigned ? `, ${unassigned} waiting for a crew` : ", every job has a crew"}`}
        style={{ "--i": 0 } as CSSProperties}
        actions={
          <>
            <div className="ma-legend is-static">
              {locs.map((l) => (
                <span key={l}>
                  <i style={{ background: locColor(l) }} />
                  {l}
                </span>
              ))}
            </div>
            <Seg
              size="sm"
              label="Range"
              value={view}
              onPick={setView}
              items={[
                { id: "week", label: "Week" },
                { id: "today", label: "Today" },
              ]}
            />
          </>
        }
      >
        {view === "week" ? (
          <CrewWeek lanes={lanes} jobs={jobs} days={days} nowDay={dow} nowHour={nowHour} live={weekday} onAssign={assign} />
        ) : (
          <Gantt lanes={lanes} jobs={jobs.filter((j) => j.day === dow).map((j) => ({ ...j, day: 0 }))} days={[days[dow]]} from={8} to={18} nowDay={0} nowHour={nowHour} onAssign={assign} />
        )}
      </Card>

      <div className="ma-row ma-row-b">
        <Card
          title="Yards and vans"
          meta="This week's sites by yard, vans on the road"
          style={{ "--i": 1 } as CSSProperties}
          actions={
            <Chip tone="ok" dot>
              {sites.filter((s) => s.van).length} vans out
            </Chip>
          }
        >
          <DepotMap depots={depots} sites={sites} active={active} onActive={setActive} />
        </Card>
        <Card title={a.chartTitle} meta="Stacked by yard" style={{ "--i": 2 } as CSSProperties}>
          {a.stacked && a.legend && <StackedCols cols={a.stacked} legend={a.legend} color={color} />}
        </Card>
        <Card
          title={noun.grid}
          meta="Last 26 weeks"
          style={{ "--i": 3 } as CSSProperties}
          actions={
            <IconBtn label={"Open " + noun.grid} onClick={openDrawer}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17 17 7 M8 7h9v9" />
              </svg>
            </IconBtn>
          }
        >
          <div className="mx-cg-stats">
            <div>
              <b>{grid.total.toLocaleString("en-IE")}</b>
              <span>{noun.unit}</span>
            </div>
            <div>
              <b>{grid.busiest.v}</b>
              <span>busiest day</span>
            </div>
          </div>
          <div className="mx-cg-open" onClick={openDrawer} title="Open as a skyline">
            <ContribGrid grid={grid} unit={noun.unit} />
          </div>
        </Card>
      </div>
    </>
  );
}
