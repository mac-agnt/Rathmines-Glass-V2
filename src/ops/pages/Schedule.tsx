/* Scheduling and dispatch: the diary that replaces the paper one. The board is the
   main surface; emergencies are planned above it and nothing moves without approval. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import "../../styles/ops-plan.css";
import { Avatar, Btn, Chip, Empty, IconBtn, PageHead, SectionHead, Seg } from "../../components/ui";
import { dayInText, addDays, addWorkdays, fmtDate, fmtDay, fmtWhen, hhmm, isWorkday, mins, NOW, timeOf, TODAY, weekday } from "../clock";
import { FIELD, PEOPLE, PERSON } from "../fixtures";
import { actions, classify, getState, goModule, openJob, useOps } from "../store";
import {
  absent, apptEnd, busy, byId, capacity, conflictsFor, customerOf, DAY_END, DAY_START, dayAppts, findSlots, hasSkill, jobOf, liveJobs,
  nextAppt, personName, plural, propertyOf, unscheduled, VISIT_LABEL, type Slot,
} from "../selectors";
import { BrandTag, bookingType, cx, Field, Icon, ICON, MessageCard, Modal, Rag, Sim, slotNeed, SlotPicker, Timeline, useFocus } from "../ui";
import type { Appointment, DispatchPlan, Enquiry, Job, OpsData, PersonId, VisitType } from "../types";

type View = "day" | "week" | "glazier";

/* ── helpers ──────────────────────────────────────────────────────────── */

const hrs = (m: number) => `${Math.round(m / 6) / 10} h`;
const mondayOf = (date: string) => addDays(date, -((weekday(date) + 6) % 7));
const stepWorkday = (date: string, dir: 1 | -1) => {
  let x = addDays(date, dir);
  while (!isWorkday(x)) x = addDays(x, dir);
  return x;
};
const crewNames = (c: PersonId[]) => c.map(personName).join(" and ");
const jobName = (d: OpsData, jobId: string) => {
  const j = jobOf(d, jobId);
  return j ? customerOf(d, j).name : jobId;
};
const apptSkills = (j: Job, type: VisitType) => (type === "install" || type === "emergency" ? j.skills : slotNeed(j, "measure").skills);
const isHold = (a: Appointment) => /provisional/i.test(a.note || "");

/** Overlaps and absences on one visit. A glazier finishing a fitting before an emergency is a note, not a clash. */
function clashesOf(d: OpsData, a: Appointment) {
  if (a.status === "done" || a.status === "cancelled") return [];
  return conflictsFor(d, a, a.id).map((c) => ({
    label: c.label,
    soft: !!c.appt && ((a.type === "emergency" && c.appt.status === "onsite") || (a.status === "onsite" && c.appt.type === "emergency")),
  }));
}

/** A proposed plan is only safe to approve if the diary has not changed under it. */
function planIssues(d: OpsData, p: DispatchPlan): string[] {
  const out: string[] = [];
  const scratch: OpsData = { ...d, appointments: d.appointments.map((a) => ({ ...a })) };
  p.moves.forEach((m) => {
    const a = scratch.appointments.find((x) => x.id === m.apptId);
    if (!a || a.status !== "booked") out.push("A visit this plan would move has since changed.");
    else Object.assign(a, { date: m.date, start: m.start, crew: m.crew });
  });
  scratch.appointments.push({ id: "scratch", jobId: p.jobId, type: "emergency", date: p.date, start: p.start, mins: p.mins, crew: p.crew, status: "booked" });
  p.moves.forEach((m) => {
    const a = scratch.appointments.find((x) => x.id === m.apptId);
    if (a) conflictsFor(scratch, { date: m.date, start: m.start, mins: a.mins, crew: m.crew }, a.id).forEach((c) => out.push(c.label + "."));
  });
  conflictsFor(scratch, p, "scratch").filter((c) => c.appt?.status !== "onsite").forEach((c) => out.push(c.label + "."));
  return [...new Set(out)];
}

/** The first time one named glazier is free for `length` minutes. */
function nextFree(d: OpsData, p: PersonId, length: number): Slot | undefined {
  let date = TODAY;
  for (let i = 0; i < 40; i++, date = addDays(date, 1)) {
    if (!isWorkday(date)) continue;
    for (let t = mins(DAY_START); t + length <= mins(DAY_END); t += 30) {
      if (date === TODAY && t < mins(timeOf(NOW)) + 30) continue;
      if (!conflictsFor(d, { date, start: hhmm(t), mins: length, crew: [p] }).length) return { date, start: hhmm(t), crew: [p] };
    }
  }
  return undefined;
}

/* ── page ─────────────────────────────────────────────────────────────── */

export default function Schedule() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("schedule");
  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(TODAY);
  const [who, setWho] = useState<PersonId>("phil");
  const [appt, setAppt] = useState<{ id: string; mode: ApptMode } | null>(null);
  const [bookId, setBookId] = useState<string | null>(null);
  const [emSel, setEmSel] = useState("");
  const [emShut, setEmShut] = useState(false);
  const desk = useRef<HTMLDivElement>(null);
  const showEmergency = (id: string) => {
    setEmSel(id);
    setEmShut(false);
    requestAnimationFrame(() => desk.current?.scrollIntoView({ block: "nearest" }));
  };
  const hi = new Set(focus?.ids || []);

  useEffect(() => {
    if (!focus) return;
    const s = getState().data;
    if (focus.id) {
      const plan = byId(s.plans, focus.id);
      const a = byId(s.appointments, focus.id);
      const j = jobOf(s, focus.id);
      if (plan) { showEmergency(plan.jobId); setDate(plan.date); setView("day"); }
      else if (a) { setDate(a.date); setView("day"); setAppt({ id: a.id, mode: a.status === "booked" ? "move" : "view" }); }
      else if (j) {
        const next = nextAppt(s, j.id);
        if (j.urgency === "emergency" && j.stage !== "complete") showEmergency(j.id);
        else if (next) { setDate(next.date); setView("day"); setAppt({ id: next.id, mode: "view" }); }
        else if (!j.cancelled && ["enquiry", "measure", "measured", "ready"].includes(j.stage)) setBookId(j.id);
        else openJob(j.id, "visits");
      }
    } else if (focus.ids) {
      const em = focus.ids.find((id) => jobOf(s, id)?.urgency === "emergency");
      if (em) showEmergency(em);
      const booked = s.appointments.find((a) => focus.ids!.includes(a.jobId) && a.status === "booked" && a.date >= TODAY);
      if (booked) setDate(booked.date);
    }
  }, [focus?.seq]);

  const waiting = unscheduled(d);
  const todays = dayAppts(d, TODAY);
  const free = capacity(d, TODAY).reduce((t, c) => t + c.free, 0);
  const clashCount = d.appointments.filter((a) => a.date >= TODAY && clashesOf(d, a).some((c) => !c.soft)).length;
  const calls = d.enquiries.filter((e) => e.urgency === "emergency" && !e.jobId && (e.status === "new" || e.status === "callback"));
  const emJobs = liveJobs(d).filter((j) => j.urgency === "emergency" && (j.stage === "enquiry" || j.stage === "measure" || d.plans.some((p) => p.jobId === j.id && p.status === "proposed")));
  const hasEmergency = calls.length + emJobs.length > 0;

  const simulate = () => {
    const id = actions.simulateEmergencyCall();
    const e = byId(getState().data.enquiries, id);
    showEmergency(e?.jobId || id);
  };

  const openAppt = (id: string) => setAppt({ id, mode: "view" });
  const weekStart = mondayOf(date);

  return (
    <div className="ui-page is-wide sch">
      <PageHead
        title="Scheduling and dispatch"
        sub={`${plural(todays.length, "visit")} today, ${plural(waiting.length, "job")} waiting for a date, ${hrs(free)} of glazier time still free today${clashCount ? `, ${plural(clashCount, "visit")} with a clash` : ""}.`}
        actions={<Btn variant={hasEmergency ? "secondary" : "primary"} icon={<Icon d={ICON.phone} />} onClick={simulate}>Simulate emergency call</Btn>}
      >
        <Seg label="Diary view" value={view} onPick={(v) => setView(v as View)} items={[{ id: "day", label: "Day" }, { id: "week", label: "Week" }, { id: "glazier", label: "By glazier" }]} />
        {view !== "glazier" && (
          <div className="sch-nav">
            <IconBtn label={view === "day" ? "Previous working day" : "Previous week"} onClick={() => setDate(view === "day" ? stepWorkday(date, -1) : addDays(date, -7))}><Icon d="M15 5l-7 7 7 7" /></IconBtn>
            <b>{view === "day" ? (fmtDay(date) === fmtDate(date) ? fmtDate(date) : `${fmtDay(date)}, ${fmtDate(date)}`) : `Week of ${fmtDate(weekStart)}`}</b>
            <IconBtn label={view === "day" ? "Next working day" : "Next week"} onClick={() => setDate(view === "day" ? stepWorkday(date, 1) : addDays(date, 7))}><Icon d="M9 5l7 7-7 7" /></IconBtn>
            <Btn size="sm" variant="ghost" onClick={() => setDate(TODAY)} disabled={date === TODAY} title={date === TODAY ? "Already showing today" : undefined}>Today</Btn>
          </div>
        )}
        {view === "glazier" && <Seg label="Glazier" size="sm" value={who} onPick={(v) => setWho(v as PersonId)} items={FIELD.map((p) => ({ id: p, label: personName(p) }))} />}
      </PageHead>
      {banner}
      <div ref={desk} className="sch-desk">
        {hasEmergency && <EmergencyDesk d={d} calls={calls} jobs={emJobs} sel={emSel} shut={emShut} onShut={setEmShut} onSel={showEmergency} onShow={(day) => { setDate(day); setView("day"); }} />}
      </div>

      <div className="sch-layout">
        <div className="sch-main">
          {view === "day" && <DayBoard d={d} date={date} hi={hi} onAppt={openAppt} onPerson={(p) => { setWho(p); setView("glazier"); }} onEmergency={showEmergency} />}
          {view === "week" && <WeekBoard d={d} start={weekStart} hi={hi} onAppt={openAppt} onDay={(x) => { setDate(x); setView("day"); }} onPerson={(p) => { setWho(p); setView("glazier"); }} />}
          {view === "glazier" && <GlazierDiary d={d} person={who} hi={hi} onAppt={openAppt} />}
          {view !== "glazier" && <Ahead d={d} date={date} onDay={(x) => { setDate(x); setView("day"); }} />}
        </div>
        <aside className="sch-side">
          <Tray d={d} jobs={waiting} hi={hi} onBook={setBookId} onDispatch={showEmergency} />
          <Away d={d} />
        </aside>
      </div>

      {appt && byId(d.appointments, appt.id) && <ApptModal key={appt.id + appt.mode} d={d} a={byId(d.appointments, appt.id)!} initial={appt.mode} onClose={() => setAppt(null)} onMoved={setDate} />}
      {bookId && jobOf(d, bookId) && <BookModal d={d} j={jobOf(d, bookId)!} onClose={() => setBookId(null)} />}
    </div>
  );
}

/* ── day board ────────────────────────────────────────────────────────── */

interface Block {
  key: string; start: string; mins: number; kind: VisitType; title: string; note: string; open: () => void;
  ghost?: boolean; moving?: boolean; done?: boolean; onsite?: boolean; hold?: boolean; clash?: boolean; soft?: boolean; hi?: boolean;
}

function laneUp(blocks: Block[]) {
  const ends: number[] = [];
  const placed = [...blocks].sort((a, b) => a.start.localeCompare(b.start)).map((b) => {
    let lane = ends.findIndex((e) => e <= mins(b.start));
    if (lane < 0) lane = ends.length;
    ends[lane] = mins(b.start) + b.mins;
    return { ...b, lane };
  });
  return { placed, lanes: Math.max(1, ends.length) };
}

function blocksFor(d: OpsData, p: PersonId, date: string, hi: Set<string>, onAppt: (id: string) => void, onEmergency: (id: string) => void): Block[] {
  const pending = d.plans.filter((x) => x.status === "proposed");
  const out: Block[] = dayAppts(d, date).filter((a) => a.crew.includes(p)).map((a) => {
    const c = clashesOf(d, a);
    const moving = pending.some((x) => x.moves.some((m) => m.apptId === a.id));
    return {
      key: a.id, start: a.start, mins: a.mins, kind: a.type, title: jobName(d, a.jobId), open: () => onAppt(a.id),
      note: a.status === "done" ? "Done" : a.status === "onsite" ? "On site now" : moving ? "Would move" : isHold(a) ? "Provisional hold" : VISIT_LABEL[a.type],
      done: a.status === "done", onsite: a.status === "onsite", hold: isHold(a), moving,
      clash: c.some((x) => !x.soft), soft: c.some((x) => x.soft), hi: hi.has(a.jobId),
    };
  });
  pending.forEach((plan) => {
    if (plan.date === date && plan.crew.includes(p))
      out.push({ key: plan.id, start: plan.start, mins: plan.mins, kind: "emergency", title: jobName(d, plan.jobId), note: "Proposed emergency", ghost: true, open: () => onEmergency(plan.jobId) });
    plan.moves.forEach((m) => {
      const a = byId(d.appointments, m.apptId);
      if (a && m.date === date && m.crew.includes(p))
        out.push({ key: plan.id + m.apptId, start: m.start, mins: a.mins, kind: a.type, title: jobName(d, a.jobId), note: "Proposed new time", ghost: true, open: () => onEmergency(plan.jobId) });
    });
  });
  return out;
}

function DayBoard({ d, date, hi, onAppt, onPerson, onEmergency }: { d: OpsData; date: string; hi: Set<string>; onAppt: (id: string) => void; onPerson: (p: PersonId) => void; onEmergency: (id: string) => void }) {
  const list = dayAppts(d, date);
  const rows = FIELD.map((p) => ({ p, ...laneUp(blocksFor(d, p, date, hi, onAppt, onEmergency)) }));
  const all = rows.flatMap((r) => r.placed);
  const from = Math.min(8 * 60, ...all.map((b) => Math.floor(mins(b.start) / 60) * 60));
  const to = Math.max(18 * 60, ...all.map((b) => Math.ceil((mins(b.start) + b.mins) / 60) * 60));
  const span = to - from;
  const at = (m: number) => ((m - from) / span) * 100 + "%";
  const hours = Array.from({ length: span / 60 }, (_, i) => from / 60 + i);
  const cap = capacity(d, date);

  return (
    <section className="sch-panel" aria-label={"Day board " + fmtDate(date)}>
      <div className="sch-scroll">
        <div className="sch-day" style={{ "--hours": hours.length } as CSSProperties}>
          <div className="sch-axis">
            <span>Glazier</span>
            <div>{hours.map((h) => <i key={h} style={{ left: at(h * 60) }}>{String(h).padStart(2, "0")}:00</i>)}</div>
          </div>
          {rows.map(({ p, placed, lanes }) => {
            const c = cap.find((x) => x.personId === p)!;
            return (
              <div key={p} className="sch-row">
                <button type="button" className="sch-who" onClick={() => onPerson(p)} title={`Open ${personName(p)}'s diary`}>
                  <Avatar name={personName(p)} color={PERSON[p].tint} size={28} />
                  <span>
                    <b>{personName(p)}</b>
                    <small>{c.away ? `Away: ${c.away}` : `${hrs(c.used)} of ${hrs(c.total)} booked`}</small>
                    <span className="sch-meter"><i style={{ width: c.pct + "%" }} className={cx(c.pct >= 85 && "is-full")} /></span>
                  </span>
                </button>
                <div className={cx("sch-lane", c.away && "is-away")} style={{ height: lanes * 56 + 8 }}>
                  {date === TODAY && <span className="sch-now" style={{ left: at(mins(timeOf(NOW))) }} aria-hidden="true" />}
                  {c.away && !placed.length && <em>{c.away}</em>}
                  {placed.map((b) => (
                    <button
                      key={b.key} type="button" onClick={b.open}
                      className={cx("sch-block", "is-" + b.kind, b.ghost && "is-ghost", b.moving && "is-moving", b.done && "is-done", b.hold && "is-hold", b.clash && "is-clash", b.hi && "is-hi")}
                      style={{ left: at(mins(b.start)), width: `calc(${(b.mins / span) * 100}% - 3px)`, top: b.lane * 56 + 6 }}
                      title={`${b.start} to ${hhmm(mins(b.start) + b.mins)} · ${b.title} · ${b.note}`}
                    >
                      <b>{b.start} {b.title}</b>
                      <span>{b.clash ? "Clash. " : ""}{b.note}{b.soft ? ", follows current fitting" : ""}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Legend />
      <div className="sch-list">
        {!list.length && <Empty title="No visits booked this day" sub="Book from the unscheduled tray." />}
        {list.map((a) => {
          const j = jobOf(d, a.jobId)!;
          const p = propertyOf(d, j);
          const c = clashesOf(d, a);
          return (
            <button key={a.id} type="button" className={cx("sch-item", hi.has(a.jobId) && "is-hi")} onClick={() => onAppt(a.id)}>
              <span className="sch-time"><b>{a.start}</b><small>{apptEnd(a)}</small></span>
              <i className={"sch-key is-" + a.type} aria-hidden="true" />
              <span className="sch-item-main">
                <b>{customerOf(d, j).name}</b>
                <small>{VISIT_LABEL[a.type]} · {p.area} · {a.mins} min · {crewNames(a.crew)}</small>
                <small>{j.equipment.join(", ") || "Standard kit"}{a.note ? ` · ${a.note}` : ""}</small>
              </span>
              {c.some((x) => !x.soft) ? <Chip tone="bad">Clash</Chip> : c.length ? <Chip tone="warn">Tight handover</Chip> : a.status === "onsite" ? <Chip tone="accent" dot>On site</Chip> : a.status === "done" ? <Chip tone="ok">Done</Chip> : <Chip>Booked</Chip>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

const Legend = () => (
  <div className="sch-legend">
    {(["measure", "install", "emergency", "remeasure"] as VisitType[]).map((t) => <span key={t}><i className={"sch-key is-" + t} />{VISIT_LABEL[t]}</span>)}
    <span><i className="sch-key is-ghost" />Proposed, not booked</span>
  </div>
);

/* ── week board ───────────────────────────────────────────────────────── */

function WeekBoard({ d, start, hi, onAppt, onDay, onPerson }: { d: OpsData; start: string; hi: Set<string>; onAppt: (id: string) => void; onDay: (x: string) => void; onPerson: (p: PersonId) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((x) => isWorkday(x) || dayAppts(d, x).length > 0);
  const cols = { gridTemplateColumns: `130px repeat(${days.length}, minmax(116px, 1fr))` };
  return (
    <section className="sch-panel" aria-label="Week board">
      <div className="sch-scroll">
        <div className="sch-week">
          <div className="sch-wrow is-head" style={cols}>
            <span>Glazier</span>
            {days.map((x) => (
              <button key={x} type="button" className={cx(x === TODAY && "is-today")} onClick={() => onDay(x)} title="Open this day">
                <b>{fmtDate(x)}</b>
                <small>{plural(dayAppts(d, x).length, "visit")}</small>
              </button>
            ))}
          </div>
          {FIELD.map((p) => (
            <div key={p} className="sch-wrow" style={cols}>
              <button type="button" className="sch-who" onClick={() => onPerson(p)} title={`Open ${personName(p)}'s diary`}>
                <Avatar name={personName(p)} color={PERSON[p].tint} size={26} />
                <span><b>{personName(p)}</b><small>{PERSON[p].role}</small></span>
              </button>
              {days.map((x) => {
                const c = capacity(d, x).find((y) => y.personId === p)!;
                const blocks = blocksFor(d, p, x, hi, onAppt, () => onDay(x)).sort((a, b) => a.start.localeCompare(b.start));
                return (
                  <div key={x} className={cx("sch-cell", c.away && "is-away", x === TODAY && "is-today")}>
                    {c.away && <em>{c.away}</em>}
                    {blocks.map((b) => (
                      <button key={b.key} type="button" onClick={b.open} className={cx("sch-chip", "is-" + b.kind, b.ghost && "is-ghost", b.moving && "is-moving", b.done && "is-done", b.hold && "is-hold", b.clash && "is-clash", b.hi && "is-hi")} title={`${b.title} · ${b.note}`}>
                        <b>{b.start} to {hhmm(mins(b.start) + b.mins)}</b>
                        <span>{b.title}</span>
                        {(b.ghost || b.moving || b.clash) && <span>{b.clash ? "Clash" : b.note}</span>}
                      </button>
                    ))}
                    {!c.away && <small>{c.free ? `${hrs(c.free)} free` : "Full"}</small>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <Legend />
    </section>
  );
}

/* ── one glazier's diary ──────────────────────────────────────────────── */

function GlazierDiary({ d, person, hi, onAppt }: { d: OpsData; person: PersonId; hi: Set<string>; onAppt: (id: string) => void }) {
  const days = [TODAY, ...Array.from({ length: 9 }, (_, i) => addWorkdays(TODAY, i + 1))];
  const hour = nextFree(d, person, 60);
  const half = nextFree(d, person, 240);
  const p = PERSON[person];
  return (
    <section className="sch-panel" aria-label={`Diary for ${p.name}`}>
      <header className="sch-person">
        <Avatar name={p.name} color={p.tint} size={42} />
        <div><b>{p.name}</b><small>{p.role} · {p.skills.join(", ")}</small></div>
        <dl>
          <div><dt>Next free hour</dt><dd>{hour ? `${fmtDay(hour.date)} ${hour.start}` : "None in 40 days"}</dd></div>
          <div><dt>Next free half day</dt><dd>{half ? `${fmtDay(half.date)} ${half.start}` : "None in 40 days"}</dd></div>
        </dl>
      </header>
      {days.map((x) => {
        const c = capacity(d, x).find((y) => y.personId === person)!;
        const list = dayAppts(d, x).filter((a) => a.crew.includes(person));
        return (
          <div key={x} className="sch-agenda">
            <div className="sch-agenda-day">
              <b>{fmtDay(x)}</b>
              <small>{c.away ? `Away: ${c.away}` : `${hrs(c.used)} booked, ${hrs(c.free)} free`}</small>
              <span className="sch-meter"><i style={{ width: c.pct + "%" }} className={cx(c.pct >= 85 && "is-full")} /></span>
            </div>
            <div className="sch-agenda-list">
              {!list.length && <p className="op-dim">{c.away ? "Not available" : "Nothing booked"}</p>}
              {list.map((a) => {
                const j = jobOf(d, a.jobId)!;
                const prop = propertyOf(d, j);
                return (
                  <button key={a.id} type="button" className={cx("sch-item", hi.has(a.jobId) && "is-hi")} onClick={() => onAppt(a.id)}>
                    <span className="sch-time"><b>{a.start}</b><small>{apptEnd(a)}</small></span>
                    <i className={"sch-key is-" + a.type} aria-hidden="true" />
                    <span className="sch-item-main">
                      <b>{customerOf(d, j).name}, {j.title.toLowerCase()}</b>
                      <small>{VISIT_LABEL[a.type]} · {prop.address}, {prop.area}{a.crew.length > 1 ? ` · with ${crewNames(a.crew.filter((y) => y !== person))}` : ""}</small>
                      <small>{j.equipment.join(", ") || "Standard kit"}{prop.access ? ` · ${prop.access}` : ""}</small>
                    </span>
                    {clashesOf(d, a).some((y) => !y.soft) ? <Chip tone="bad">Clash</Chip> : isHold(a) ? <Chip>Provisional</Chip> : a.status === "onsite" ? <Chip tone="accent" dot>On site</Chip> : a.status === "done" ? <Chip tone="ok">Done</Chip> : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}

/* ── capacity ahead ───────────────────────────────────────────────────── */

function Ahead({ d, date, onDay }: { d: OpsData; date: string; onDay: (x: string) => void }) {
  const days = [TODAY, ...Array.from({ length: 11 }, (_, i) => addWorkdays(TODAY, i + 1))];
  return (
    <>
      <SectionHead title="Capacity ahead" meta="Share of each 9 hour day already booked. Press a day to open it." />
      <section className="sch-panel sch-scroll">
        <table className="sch-heat">
          <thead><tr><th />{days.map((x) => <th key={x}>{x === TODAY ? "Today" : fmtDate(x).replace(/ [A-Z][a-z]+$/, "")}</th>)}</tr></thead>
          <tbody>
            {FIELD.map((p) => (
              <tr key={p}>
                <th scope="row">{personName(p)}</th>
                {days.map((x) => {
                  const c = capacity(d, x).find((y) => y.personId === p)!;
                  return (
                    <td key={x}>
                      <button type="button" className={cx("sch-heat-cell", c.away && "is-away", x === date && "is-on")} style={{ "--p": c.pct } as CSSProperties} onClick={() => onDay(x)}
                        aria-label={`${personName(p)}, ${fmtDate(x)}: ${c.away ? "away, " + c.away : c.pct + " percent booked"}`} title={c.away || `${hrs(c.free)} free`}>
                        {c.away ? "Away" : c.pct + "%"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

/* ── tray ─────────────────────────────────────────────────────────────── */

function Tray({ d, jobs, hi, onBook, onDispatch }: { d: OpsData; jobs: Job[]; hi: Set<string>; onBook: (id: string) => void; onDispatch: (id: string) => void }) {
  const narrowed = jobs.filter((j) => hi.has(j.id));
  const list = narrowed.length ? narrowed : jobs;
  return (
    <section className="sch-panel sch-tray" aria-label="Unscheduled jobs">
      <header><h3>Unscheduled</h3><span>{narrowed.length ? `${narrowed.length} of ${jobs.length}` : plural(jobs.length, "job")}</span></header>
      {!list.length && <Empty title="Everything has a date" sub="New enquiries and jobs ready for fitting land here." />}
      {list.map((j) => {
        const type = bookingType(j);
        const em = j.urgency === "emergency";
        const need = em ? { mins: j.visitMins, crew: j.crew, skills: j.skills } : slotNeed(j, type);
        const slot = findSlots(d, need, 1)[0];
        return (
          <article key={j.id} className={cx("sch-ticket", hi.has(j.id) && "is-hi")}>
            <div className="sch-ticket-top">
              <button type="button" className="op-link" onClick={() => openJob(j.id, "visits")}>{customerOf(d, j).name}</button>
              <Rag d={d} job={j} />
            </div>
            <p>{j.title}</p>
            <p className="op-dim">{em ? "Emergency visit" : VISIT_LABEL[type]} · {need.mins} min · {plural(need.crew, "person", "people")} · {need.skills.join(", ")}</p>
            <p className="op-dim">{j.equipment.join(", ") || "Standard kit"}</p>
            {j.missing.length > 0 && <p className="op-warn-text">Missing: {j.missing.join(", ")}</p>}
            <div className="sch-ticket-foot">
              <span>{slot ? <>Earliest <b>{fmtDay(slot.date)} {slot.start}</b>, {crewNames(slot.crew)}</> : "No qualified crew free in 60 days"}</span>
              <Btn size="sm" variant={em ? "danger" : "secondary"} onClick={() => (em ? onDispatch(j.id) : onBook(j.id))}>{em ? "Plan dispatch" : "Book"}</Btn>
            </div>
          </article>
        );
      })}
    </section>
  );
}

function Away({ d }: { d: OpsData }) {
  const list = d.absences.filter((a) => a.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="sch-panel sch-tray" aria-label="Staff availability">
      <header><h3>Staff availability</h3><span>{plural(list.length, "absence")} ahead</span></header>
      <div className="sch-avail">
        {PEOPLE.filter((p) => p.kind !== "office").map((p) => {
          const away = absent(d, p.id, TODAY);
          const on = d.appointments.find((a) => a.date === TODAY && a.status === "onsite" && a.crew.includes(p.id));
          const next = busy(d, p.id, TODAY).find((a) => a.status === "booked" && a.start >= timeOf(NOW));
          const later = list.find((a) => a.personId === p.id && a.date > TODAY);
          return (
            <div key={p.id}>
              <Avatar name={p.name} color={p.tint} size={24} />
              <span>
                <b>{p.name}</b>
                <small>{away ? `Away today: ${away.label}` : p.kind === "workshop" ? "In the workshop" : on ? `On site until ${apptEnd(on)}` : next ? `Free until ${next.start}` : "Free for the rest of today"}</small>
                {later && <small>{later.label}, {fmtDay(later.date)}</small>}
              </span>
              <i className={cx("sch-dot", away ? "is-away" : on ? "is-busy" : "is-free")} aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ── appointment: view, move, cancel ──────────────────────────────────── */

type ApptMode = "view" | "move" | "cancel";

function ApptModal({ d, a, initial, onClose, onMoved }: { d: OpsData; a: Appointment; initial: ApptMode; onClose: () => void; onMoved: (date: string) => void }) {
  const j = jobOf(d, a.jobId)!;
  const p = propertyOf(d, j);
  const [mode, setMode] = useState<ApptMode>(a.status === "booked" ? initial : "view");
  const [form, setForm] = useState({ date: a.date, start: a.start, crew: a.crew });
  const [note, setNote] = useState("");
  const skills = apptSkills(j, a.type);
  const label = VISIT_LABEL[a.type].toLowerCase();

  const unchanged = form.date === a.date && form.start === a.start && [...form.crew].sort().join() === [...a.crew].sort().join();
  const clashes = form.date && form.start && form.crew.length ? conflictsFor(d, { ...form, mins: a.mins }, a.id) : [];
  const blocker = !form.date || !form.start ? "Choose a date and a start time"
    : !form.crew.length ? "Choose who is going"
    : `${form.date}T${form.start}` < NOW ? "That time has already passed"
    : unchanged ? "Change the date, time or crew first"
    : clashes[0]?.label || "";
  const cautions = [
    form.crew.some((c) => !hasSkill(c, skills)) && `${crewNames(form.crew.filter((c) => !hasSkill(c, skills)))} does not list the ${skills.join(", ")} skill.`,
    a.type === "install" && form.crew.length < j.crew && `This fitting is planned for ${plural(j.crew, "person", "people")}.`,
    form.date && !isWorkday(form.date) && "That is a weekend.",
    form.start && mins(form.start) + a.mins > mins(DAY_END) && `Runs past ${DAY_END}.`,
  ].filter(Boolean) as string[];
  const suggestions = mode === "move" ? findSlots(d, { mins: a.mins, crew: a.crew.length, skills }, 3, NOW, a.id) : [];
  const toggle = (c: PersonId) => setForm({ ...form, crew: form.crew.includes(c) ? form.crew.filter((x) => x !== c) : [...form.crew, c] });
  const current = clashesOf(d, a);
  const arriveWhy = a.type === "install" && j.stage !== "ready" && j.stage !== "install" ? "This fitting cannot start until the job passes quality check" : "";

  const footer = mode === "move" ? (
    <>
      <Btn variant="ghost" onClick={() => setMode("view")}>Back</Btn>
      <Btn variant="primary" disabled={!!blocker} title={blocker || undefined} onClick={() => { if (actions.reschedule(a.id, form)) { onMoved(form.date); onClose(); } }}>Confirm move</Btn>
    </>
  ) : mode === "cancel" ? (
    <>
      <Btn variant="ghost" onClick={() => setMode("view")}>Keep it</Btn>
      <Btn variant="danger" onClick={() => { if (actions.cancelAppointment(a.id)) onClose(); }}>Confirm cancellation</Btn>
    </>
  ) : (
    <>
      <Btn variant="ghost" onClick={() => { onClose(); openJob(a.jobId, "visits"); }}>Open job</Btn>
      {a.status === "booked" && <Btn onClick={() => setMode("cancel")}>Cancel visit</Btn>}
      {a.status === "booked" && <Btn onClick={() => setMode("move")}>Move</Btn>}
      {a.status === "booked" && a.date === TODAY && <Btn variant="primary" disabled={!!arriveWhy} title={arriveWhy || undefined} onClick={() => actions.arrive(a.id)}>Record arrival</Btn>}
      {a.status === "onsite" && a.type !== "install" && <Btn onClick={() => { onClose(); goModule("measure", { id: a.jobId }); }}>Measurement form</Btn>}
      {a.status === "onsite" && a.type !== "install" && <Btn variant="primary" onClick={() => actions.completeAttend(a.id, note)}>Close visit</Btn>}
      {a.status === "onsite" && a.type === "install" && <Btn variant="primary" onClick={() => { onClose(); openJob(a.jobId); }}>Record completion on the job</Btn>}
    </>
  );

  return (
    <Modal title={`${mode === "move" ? "Move" : mode === "cancel" ? "Cancel" : ""} ${mode === "view" ? VISIT_LABEL[a.type] : label}: ${customerOf(d, j).name}`.trim()} sub={`${j.id} · ${j.title}`} onClose={onClose} width={640} footer={footer}>
      <div className="op-stack">
        <dl className="op-kv">
          <div><dt>When</dt><dd>{fmtDay(a.date)} {a.start} to {apptEnd(a)}</dd></div>
          <div><dt>Who</dt><dd>{crewNames(a.crew)}</dd></div>
          <div><dt>Duration</dt><dd>{a.mins} min</dd></div>
          <div><dt>Status</dt><dd>{a.status === "onsite" ? "On site" : a.status === "booked" ? (isHold(a) ? "Provisional hold" : "Booked") : a.status === "done" ? "Done" : "Cancelled"}</dd></div>
          <div><dt>Address</dt><dd>{p.address}, {p.area}</dd></div>
          <div><dt>Access</dt><dd>{p.access || "No notes"}</dd></div>
          <div><dt>Equipment</dt><dd>{j.equipment.join(", ") || "Standard kit"}</dd></div>
          <div><dt>Note</dt><dd>{a.note || "None"}</dd></div>
        </dl>
        {mode === "view" && current.map((c) => <div key={c.label} className={cx("op-callout", c.soft ? "is-warn" : "is-bad")}><div><b>{c.soft ? "Tight handover" : "Clash"}</b><p>{c.label}.</p></div></div>)}
        {mode === "view" && a.status === "onsite" && <><p className="op-dim">A visit in progress cannot be moved or cancelled.</p>{a.type !== "install" && <Field label="Closing note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Made safe, boarded, measured" /></Field>}</>}
        {mode === "view" && a.status === "done" && <p className="op-dim">This visit is finished and stays on the record.</p>}
        {mode === "view" && a.status === "cancelled" && <p className="op-dim">This visit was cancelled and stays on the record.</p>}
        {mode === "view" && a.status === "booked" && a.date === TODAY && arriveWhy && <p className="op-dim">{arriveWhy}.</p>}
        {mode === "view" && a.status === "booked" && a.date !== TODAY && <p className="op-dim">Arrival can be recorded on the day of the visit.</p>}
        {mode === "cancel" && (
          <div className="op-callout is-warn"><div><b>Cancel the {label} on {fmtDay(a.date)} at {a.start}?</b><p>The job goes back to unscheduled and {crewNames(a.crew)} is released. A message to the customer is drafted for you to approve. Nothing is sent.</p></div></div>
        )}
        {mode === "move" && (
          <>
            <div className="sch-suggest">
              <span className="op-dim">Free slots</span>
              {suggestions.map((s) => <Btn key={s.date + s.start} size="sm" on={form.date === s.date && form.start === s.start} onClick={() => setForm({ date: s.date, start: s.start, crew: s.crew })}>{fmtDay(s.date)} {s.start}, {crewNames(s.crew)}</Btn>)}
              {!suggestions.length && <span className="op-dim">None in the next 60 days. Enter a time below.</span>}
            </div>
            <div className="op-form">
              <Field label="New date"><input type="date" min={TODAY} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
              <Field label="New start"><input type="time" step={900} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>
            </div>
            <div className="op-btns" role="group" aria-label="Crew">
              {FIELD.map((c) => <Btn key={c} size="sm" on={form.crew.includes(c)} aria-pressed={form.crew.includes(c)} onClick={() => toggle(c)}>{personName(c)}</Btn>)}
            </div>
            {blocker && <div className={cx("op-callout", clashes.length > 0 && "is-bad")}><div><b>{clashes.length ? "Cannot move there" : blocker}</b>{clashes.map((c) => <p key={c.label}>{c.label}.</p>)}</div></div>}
            {!blocker && <div className="op-callout is-ok"><div><b>Crew is free</b><p>From {fmtDay(a.date)} {a.start}, {crewNames(a.crew)}, to {fmtDay(form.date)} {form.start}, {crewNames(form.crew)}. A customer message is drafted, not sent.</p></div></div>}
            {cautions.map((c) => <p key={c} className="op-warn-text">{c}</p>)}
          </>
        )}
      </div>
    </Modal>
  );
}

function BookModal({ d, j, onClose }: { d: OpsData; j: Job; onClose: () => void }) {
  const type = bookingType(j);
  const p = propertyOf(d, j);
  const canBook = !j.cancelled && ["enquiry", "measure", "measured", "ready"].includes(j.stage);
  return (
    <Modal title={`Book ${VISIT_LABEL[type].toLowerCase()}: ${customerOf(d, j).name}`} sub={`${j.id} · ${j.title}`} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={() => { onClose(); openJob(j.id, "visits"); }}>Open job</Btn><Btn onClick={onClose}>Close</Btn></>}>
      <div className="op-stack">
        <div className="op-btns"><BrandTag brand={j.brand} /><Rag d={d} job={j} detail /></div>
        <p className="op-body">{p.address}, {p.area}. {p.access}</p>
        <p className="op-body">Equipment: {j.equipment.join(", ") || "standard kit"}.</p>
        {j.missing.length > 0 && <div className="op-callout is-warn"><div><b>Missing: {j.missing.join(", ")}</b><p>You can still book. Confirm these on the call.</p></div></div>}
        {canBook ? <SlotPicker job={j} type={type} onBooked={onClose} /> : <p className="op-dim">Fitting can be booked once the job passes quality check.</p>}
        <p className="op-dim">Booking drafts a confirmation for you to approve. Nothing is sent.</p>
      </div>
    </Modal>
  );
}

/* ── emergency dispatch ───────────────────────────────────────────────── */

function EmergencyDesk({ d, calls, jobs, sel, shut, onShut, onSel, onShow }: { d: OpsData; calls: Enquiry[]; jobs: Job[]; sel: string; shut: boolean; onShut: (x: boolean) => void; onSel: (id: string) => void; onShow: (date: string) => void }) {
  const items = [
    ...calls.map((e) => ({ id: e.id, label: e.name, state: "New call", tone: "bad" as const })),
    ...jobs.map((j) => {
      const plan = d.plans.some((p) => p.jobId === j.id && p.status === "proposed");
      const on = d.appointments.find((a) => a.jobId === j.id && a.type === "emergency" && (a.status === "booked" || a.status === "onsite"));
      return { id: j.id, label: customerOf(d, j).name, state: plan ? "Awaiting approval" : on ? (on.status === "onsite" ? "On site" : "Dispatched") : j.stage === "measure" ? "Attended" : "Nobody booked", tone: plan ? ("warn" as const) : on || j.stage === "measure" ? ("ok" as const) : ("bad" as const) };
    }),
  ];
  const id = items.some((x) => x.id === sel) ? sel : items[0].id;
  const call = calls.find((e) => e.id === id);
  const job = jobs.find((j) => j.id === id);
  return (
    <section className="sch-em" aria-label="Emergency dispatch">
      <header>
        <span className="sch-em-title"><Icon d={ICON.alert} size={17} /><b>Emergency dispatch</b></span>
        <div className="sch-em-tabs" role="group" aria-label="Emergency jobs">
          {items.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => onSel(x.id)}>
              {x.label}<Chip tone={x.tone}>{x.state}</Chip>
            </button>
          ))}
        </div>
        <Btn size="sm" variant="ghost" aria-expanded={!shut} onClick={() => onShut(!shut)}>{shut ? "Show" : "Fold away"}</Btn>
      </header>
      {!shut && call && <CallCard call={call} onCreated={onSel} />}
      {!shut && job && <Dispatch key={job.id} d={d} j={job} onShow={onShow} />}
    </section>
  );
}

function CallCard({ call, onCreated }: { call: Enquiry; onCreated: (jobId: string) => void }) {
  const why = classify(`${call.subject} ${call.body}`).why;
  const able = FIELD.filter((p) => hasSkill(p, ["shopfront"]));
  return (
    <div className="sch-em-body">
      <div className="sch-em-col">
        <h4>{call.subject}</h4>
        <p className="op-body">{call.body}</p>
        <p className="op-dim">{call.name} · {call.phone} · {call.location} · received {fmtWhen(call.at)} by {call.channel}</p>
      </div>
      <div className="sch-em-col">
        <h4>Urgency</h4>
        <p><Chip tone="bad">Emergency</Chip></p>
        <p className="op-body">{why}</p>
        <p className="op-dim">Qualified for shopfront work: {crewNames(able)}.</p>
      </div>
      <div className="sch-em-col">
        <h4>Next step</h4>
        <p className="op-body">Create the job, then Pulse drafts a dispatch plan for you to approve. Nobody is booked or told anything before that.</p>
        <div className="op-btns">
          <Btn variant="primary" onClick={() => { const jobId = actions.convertEnquiry(call.id); if (jobId) onCreated(jobId); }}>Create job and draft plan</Btn>
          <Btn variant="ghost" onClick={() => goModule("desk", { id: call.id })}>Open on the desk</Btn>
        </div>
        <Sim>Call simulated</Sim>
      </div>
    </div>
  );
}

function Dispatch({ d, j, onShow }: { d: OpsData; j: Job; onShow: (date: string) => void }) {
  const plan = [...d.plans].reverse().find((p) => p.jobId === j.id && p.status === "proposed");
  const approved = [...d.plans].reverse().find((p) => p.jobId === j.id && p.status === "approved");
  const visit = d.appointments.find((a) => a.jobId === j.id && a.type === "emergency" && (a.status === "booked" || a.status === "onsite"));
  const [confirm, setConfirm] = useState(false);
  const [alt, setAlt] = useState<{ slot: Slot; mins: number; label: string } | null>(null);
  const c = customerOf(d, j), p = propertyOf(d, j);
  const issues = plan ? planIssues(d, plan) : [];
  const window = plan || visit;

  const full = findSlots(d, { mins: j.visitMins, crew: j.crew, skills: j.skills }, 2);
  const solo = findSlots(d, { mins: 60, crew: 1, skills: j.skills }, 1);
  const alternatives = [
    ...full.map((slot) => ({ slot, mins: j.visitMins, label: "Full crew, nothing else moves" })),
    ...(j.crew > 1 ? solo.map((slot) => ({ slot, mins: 60, label: "One glazier to make safe and board up" })) : []),
  ].sort((a, b) => (a.slot.date + a.slot.start).localeCompare(b.slot.date + b.slot.start));

  const bookAlt = () => {
    if (!alt) return;
    if (plan) actions.rejectPlan(plan.id);
    actions.book(j.id, { type: "emergency", date: alt.slot.date, start: alt.slot.start, mins: alt.mins, crew: alt.slot.crew });
    setAlt(null);
  };

  const related = new Set([j.id, ...(approved?.moves.map((m) => byId(d.appointments, m.apptId)?.jobId || "") || [])]);
  const drafts = d.messages.filter((m) => m.status === "draft" && m.jobId && related.has(m.jobId));

  return (
    <>
      <div className="sch-em-body">
        <div className="sch-em-col">
          <h4>Damage and urgency</h4>
          <p className="op-body">{j.description}</p>
          <p className="op-dim">{p.address}, {p.area} · {c.phone}</p>
          <dl className="op-kv">
            <div><dt>Urgency</dt><dd>Emergency: {classify(j.description).why}</dd></div>
            <div><dt>Needs</dt><dd>{plural(j.crew, "person", "people")}, {j.skills.join(", ")}, {j.visitMins} min</dd></div>
            <div><dt>Equipment</dt><dd>{j.equipment.join(", ") || "Standard kit"}</dd></div>
          </dl>
          <div className="op-btns"><Btn size="sm" onClick={() => openJob(j.id)}>Open job</Btn></div>
        </div>

        <div className="sch-em-col">
          <h4>Qualified glaziers</h4>
          <div className="sch-quals">
            {FIELD.map((id) => {
              const ok = hasSkill(id, j.skills);
              const away = absent(d, id, TODAY);
              const clash = window && ok ? conflictsFor(d, window, visit?.id).filter((x) => x.personId === id && x.appt?.jobId !== j.id) : [];
              const free = ok ? nextFree(d, id, 60) : undefined;
              const picked = window?.crew.includes(id);
              return (
                <div key={id} className={cx(!ok && "is-out")}>
                  <Avatar name={personName(id)} color={PERSON[id].tint} size={24} />
                  <span>
                    <b>{personName(id)}</b>
                    <small>{!ok ? `Not qualified: no ${j.skills.join(", ")} skill` : away ? `Away: ${away.label}` : clash.length ? clash.map((x) => x.label.replace(personName(id) + " has ", "Has ") + (plan?.moves.some((m) => m.apptId === x.appt?.id) ? ", which this plan moves" : x.appt?.status === "onsite" ? ", finishes that first" : "")).join(". ") : window ? "Free for this window" : free ? `Next free ${dayInText(free.date)} ${free.start}` : "No free hour soon"}</small>
                  </span>
                  {picked && <Chip tone="accent">{plan ? "Proposed" : "Booked"}</Chip>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="sch-em-col is-plan">
          {plan ? (
            <>
              <h4>Proposed plan, waiting for approval</h4>
              <p className="sch-em-when"><b>{fmtDay(plan.date)} {plan.start} to {hhmm(mins(plan.start) + plan.mins)}</b><span>{crewNames(plan.crew)}</span></p>
              <p className="op-body">{plan.reason}</p>
              <h4>{plan.moves.length ? `${plural(plan.moves.length, "appointment")} affected` : "No other appointments move"}</h4>
              {plan.moves.map((m) => {
                const a = byId(d.appointments, m.apptId)!;
                return (
                  <button key={m.apptId} type="button" className="sch-move" onClick={() => openJob(a.jobId, "visits")}>
                    <b>{jobName(d, a.jobId)}, {VISIT_LABEL[a.type].toLowerCase()}</b>
                    <span><s>{fmtDay(a.date)} {a.start}, {crewNames(a.crew)}</s><Icon d={ICON.arrow} size={13} /><em>{fmtDay(m.date)} {m.start}, {crewNames(m.crew)}</em></span>
                    <small>Customer notice will be drafted for your approval</small>
                  </button>
                );
              })}
              {issues.length > 0 && <div className="op-callout is-bad"><div><b>The diary has changed since this plan</b>{issues.map((x) => <p key={x}>{x}</p>)}</div></div>}
              <div className="op-btns">
                <Btn variant="primary" disabled={issues.length > 0} title={issues[0]} onClick={() => setConfirm(true)}>Approve plan</Btn>
                {issues.length > 0 && <Btn onClick={() => actions.proposeEmergency(j.id)}>Prepare a fresh plan</Btn>}
                <Btn variant="ghost" onClick={() => actions.rejectPlan(plan.id)}>Reject</Btn>
                <Btn variant="ghost" onClick={() => onShow(plan.date)}>See on the board</Btn>
              </div>
            </>
          ) : visit ? (
            <>
              <h4>{visit.status === "onsite" ? "Glaziers on site" : "Dispatch approved"}</h4>
              <p className="sch-em-when"><b>{fmtDay(visit.date)} {visit.start} to {apptEnd(visit)}</b><span>{crewNames(visit.crew)}</span></p>
              {approved?.moves.map((m) => {
                const a = byId(d.appointments, m.apptId);
                return a ? <p key={m.apptId} className="op-body">{jobName(d, a.jobId)} {VISIT_LABEL[a.type].toLowerCase()} is now {dayInText(a.date)} {a.start} with {crewNames(a.crew)}.</p> : null;
              })}
              <div className="op-btns">
                {visit.status === "booked" && visit.date === TODAY && <Btn variant="primary" onClick={() => actions.arrive(visit.id)}>Record arrival</Btn>}
                {visit.status === "onsite" && <Btn variant="primary" onClick={() => goModule("measure", { id: j.id })}>Open measurement form</Btn>}
                <Btn variant="ghost" onClick={() => onShow(visit.date)}>See on the board</Btn>
              </div>
              <Sim>Assignment to the glazier view is simulated</Sim>
            </>
          ) : j.stage === "measure" ? (
            <>
              <h4>Emergency visit closed</h4>
              <p className="op-body">{j.nextAction}</p>
              <div className="op-btns"><Btn variant="primary" onClick={() => goModule("measure", { id: j.id })}>Open measurement form</Btn></div>
            </>
          ) : (
            <>
              <h4>Nobody is booked</h4>
              <p className="op-body">No plan is waiting and the diary is unchanged. Prepare a new plan or choose an alternative.</p>
              <div className="op-btns"><Btn variant="primary" onClick={() => actions.proposeEmergency(j.id)}>Prepare dispatch plan</Btn></div>
            </>
          )}
        </div>
      </div>

      {!visit && j.stage === "enquiry" && (
        <div className="sch-em-extra">
          <h4>Suggested alternatives</h4>
          <div className="sch-alts">
            {alternatives.map((x) => (
              <button key={x.slot.date + x.slot.start + x.mins} type="button" onClick={() => setAlt(x)}>
                <b>{fmtDay(x.slot.date)} {x.slot.start}</b>
                <span>{crewNames(x.slot.crew)} · {x.mins} min</span>
                <small>{x.label}</small>
              </button>
            ))}
            {!alternatives.length && <p className="op-dim">No qualified glazier is free without moving something.</p>}
          </div>
        </div>
      )}

      {(approved || visit) && (
        <div className="sch-em-extra sch-em-after">
          <div className="op-stack">
            <h4>Customer notices {drafts.length ? `to approve (${drafts.length})` : ""}</h4>
            {drafts.map((m) => <MessageCard key={m.id} id={m.id} />)}
            {!drafts.length && <p className="op-dim">No drafts waiting.</p>}
          </div>
          <div className="op-stack">
            <h4>Job history</h4>
            <Timeline d={d} jobId={j.id} limit={6} />
          </div>
        </div>
      )}

      {confirm && plan && (
        <Modal title="Approve this dispatch plan?" sub={`${c.name} · ${j.id}`} onClose={() => setConfirm(false)} width={560}
          footer={<><Btn variant="ghost" onClick={() => setConfirm(false)}>Not yet</Btn><Btn variant="primary" onClick={() => { actions.approvePlan(plan.id); setConfirm(false); }}>Approve and update diary</Btn></>}>
          <ul className="sch-conseq">
            <li>Book {crewNames(plan.crew)} {dayInText(plan.date)} at {plan.start} to make safe and measure.</li>
            {plan.moves.map((m) => { const a = byId(d.appointments, m.apptId)!; return <li key={m.apptId}>Move {jobName(d, a.jobId)} from {dayInText(a.date)} {a.start} to {dayInText(m.date)} {m.start}.</li>; })}
            <li>Update both job records and their history.</li>
            <li>Draft {plural(plan.moves.length + 1, "customer notice")}. Nothing is sent until you approve each one.</li>
          </ul>
        </Modal>
      )}
      {alt && (
        <Modal title="Book this alternative?" sub={`${c.name} · ${j.id}`} onClose={() => setAlt(null)} width={540}
          footer={<><Btn variant="ghost" onClick={() => setAlt(null)}>Back</Btn><Btn variant="primary" onClick={bookAlt}>Confirm booking</Btn></>}>
          <ul className="sch-conseq">
            <li>Book {crewNames(alt.slot.crew)} {dayInText(alt.slot.date)} at {alt.slot.start} for {alt.mins} minutes.</li>
            {plan && <li>Reject the proposed {plan.start} plan, so no other appointment moves.</li>}
            <li>Draft a confirmation to the customer for your approval.</li>
          </ul>
        </Modal>
      )}
    </>
  );
}
