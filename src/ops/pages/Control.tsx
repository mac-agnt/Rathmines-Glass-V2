/* Operations Control Centre: the whole lifecycle as one horizontal line, with
   what is stuck and what happens today underneath. */
import { useEffect, useRef, useState } from "react";
import { Btn, Chip, Empty, PageHead, SectionHead, Seg } from "../../components/ui";
import { addWorkdays, fmtDay, fmtWhen, TODAY } from "../clock";
import { actions, openJob, goModule, setUi, useOps } from "../store";
import {
  apptEnd, byUrgency, capacity, customerOf, dayAppts, exceptions, health, jobOf, liveJobs, missingInfo, money, nextAppt, personName, plural,
  STAGES, stageAge, stageSummary, VISIT_LABEL,
} from "../selectors";
import { cx, JobRow, useFocus } from "../ui";
import "../../styles/ops-core.css";

type Pick = { kind: "stage"; id: string } | { kind: "light"; id: "red" | "amber" | "green" } | { kind: "ids"; ids: string[]; label: string } | { kind: "missing" } | null;

export default function Control() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("control");
  const [pick, setPick] = useState<Pick>(null);
  const [day, setDay] = useState(TODAY);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus?.ids) setPick({ kind: "ids", ids: focus.ids, label: focus.label || "Selected records" }); }, [focus?.seq]);

  const live = liveJobs(d);
  const stages = stageSummary(d);
  const ex = exceptions(d);
  const missing = missingInfo(d);
  const lights = { red: 0, amber: 0, green: 0 };
  live.forEach((j) => lights[health(d, j).light]++);
  const visits = dayAppts(d, day);
  const days = [TODAY, addWorkdays(TODAY, 1), addWorkdays(TODAY, 2), addWorkdays(TODAY, 3), addWorkdays(TODAY, 4)];

  const choose = (p: Pick) => {
    setUi({ focus: null });
    setPick(p);
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };
  const filtered = !pick ? live.slice().sort(byUrgency(d))
    : pick.kind === "stage" ? stages.find((s) => s.id === pick.id)!.jobs
    : pick.kind === "light" ? live.filter((j) => health(d, j).light === pick.id).sort(byUrgency(d))
    : pick.kind === "missing" ? missing
    : d.jobs.filter((j) => pick.ids.includes(j.id));
  const heading = !pick ? "Every live job, most urgent first"
    : pick.kind === "stage" ? STAGES.find((s) => s.id === pick.id)!.label
    : pick.kind === "light" ? { red: "Overdue, blocked or urgent", amber: "Approaching or needing attention", green: "On track" }[pick.id]
    : pick.kind === "missing" ? "Jobs missing information"
    : pick.label;

  return (
    <div className="ui-page cc">
      <PageHead
        title="Control Centre"
        sub={`${plural(live.length, "live job")} · ${plural(ex.length, "exception")} · ${fmtDay(TODAY)}, Thursday 12 November`}
        actions={<Btn variant="primary" onClick={() => setUi({ enquiryForm: true })}>New enquiry</Btn>}
      />
      {banner}

      <div className="cc-lights" role="group" aria-label="Filter by traffic light">
        {(["red", "amber", "green"] as const).map((l) => (
          <button key={l} type="button" className={cx("cc-light", "is-" + l, pick?.kind === "light" && pick.id === l && "is-on")} onClick={() => choose({ kind: "light", id: l })}>
            <i /><b>{lights[l]}</b><span>{l === "red" ? "Red: overdue, blocked or urgent" : l === "amber" ? "Amber: due soon or missing info" : "Green: on time"}</span>
          </button>
        ))}
        <button type="button" className={cx("cc-light", pick?.kind === "missing" && "is-on")} onClick={() => choose({ kind: "missing" })}>
          <b>{missing.length}</b><span>Missing information</span>
        </button>
      </div>

      <section aria-label="Lifecycle">
        <div className="cc-line">
          {stages.map((s, i) => (
            <button key={s.id} type="button" className={cx("cc-stage", pick?.kind === "stage" && pick.id === s.id && "is-on", s.lights.red > 0 && "has-red")} onClick={() => choose({ kind: "stage", id: s.id })} aria-label={`${s.label}: ${plural(s.jobs.length, "job")}, ${s.lights.red} red, ${s.lights.amber} amber`}>
              <span className="cc-step">{i + 1}</span>
              <span className="cc-name">{s.label}</span>
              <b>{s.jobs.length}</b>
              <span className="cc-bar" aria-hidden="true">
                {(["red", "amber", "green"] as const).map((l) => s.lights[l] > 0 && <i key={l} className={"is-" + l} style={{ flex: s.lights[l] }} />)}
              </span>
              <span className="cc-sub">
                {s.lights.red > 0 && <em className="op-bad-text">{s.lights.red} red</em>}
                {s.lights.amber > 0 && <em className="op-warn-text">{s.lights.amber} amber</em>}
                {!s.lights.red && !s.lights.amber && <em>{s.jobs.length ? "On time" : "Empty"}</em>}
              </span>
              <span className="cc-age">{s.id === "complete" ? "last 7 days" : s.jobs.length ? `oldest ${plural(s.oldest, "day")}` : ""}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="cc-cols">
        <section className="cc-panel">
          <SectionHead title="Exceptions" />
          {!ex.length && <Empty title="Nothing red" sub="No job is overdue or blocked." />}
          <div className="cc-scroll">
            {ex.map((x) => (
              <button key={x.id} type="button" className="cc-ex" onClick={() => (x.jobId ? openJob(x.jobId) : goModule("desk", { id: x.enquiryId }))}>
                <Chip tone="bad">{x.kind}</Chip>
                <span><b>{x.title}</b><em>{x.detail}</em></span>
              </button>
            ))}
          </div>
        </section>

        <section className="cc-panel">
          <SectionHead title="Measure-ups and installs" />
          <Seg size="sm" label="Day" value={day} onPick={setDay} items={days.map((x) => ({ id: x, label: fmtDay(x).replace(/ \d+ \w+$/, "") }))} />
          {!visits.length && <Empty title="Nothing booked" action={<Btn size="sm" onClick={() => goModule("schedule")}>Open the diary</Btn>} />}
          <div className="cc-scroll">
            {visits.map((a) => {
              const j = jobOf(d, a.jobId)!;
              return (
                <button key={a.id} type="button" className="cc-visit" onClick={() => openJob(j.id, "visits")}>
                  <time>{a.start}<em>{apptEnd(a)}</em></time>
                  <span><b>{customerOf(d, j).name}</b><em>{VISIT_LABEL[a.type]} · {a.crew.map(personName).join(" and ")}</em></span>
                  <Chip tone={a.status === "done" ? "ok" : a.status === "onsite" ? "info" : "neutral"}>{a.status === "onsite" ? "On site" : a.status === "done" ? "Done" : "Booked"}</Chip>
                </button>
              );
            })}
          </div>
        </section>

        <section className="cc-panel">
          <SectionHead title="Field capacity" />
          <div className="cc-cap">
            {days.map((x) => {
              const c = capacity(d, x).filter((p) => !p.away);
              const total = c.reduce((t, p) => t + p.total, 0), free = c.reduce((t, p) => t + p.free, 0);
              const used = total ? Math.round(((total - free) / total) * 100) : 100;
              return (
                <button key={x} type="button" onClick={() => goModule("schedule", { id: x })}>
                  <span>{fmtDay(x)}</span>
                  <span className="cc-meter"><i className={cx(used >= 90 && "is-red", used >= 70 && used < 90 && "is-amber")} style={{ width: Math.min(100, used) + "%" }} /></span>
                  <em>{used}% · {Math.round(free / 60)} h free, {plural(c.length, "glazier")}</em>
                </button>
              );
            })}
          </div>
          <p className="op-dim">Booked hours against glazier working hours, absences removed.</p>
        </section>
      </div>

      <div ref={listRef}>
        <SectionHead title={heading} />
        {pick && <div className="op-btns" style={{ marginBottom: 8 }}><Btn size="sm" variant="ghost" onClick={() => choose(null)}>Show every live job</Btn></div>}
        <div className="op-list cc-jobs">
          {!filtered.length && <Empty title="No jobs here" />}
          {filtered.map((j) => {
            const a = nextAppt(d, j.id);
            return <JobRow key={j.id} d={d} job={j} onOpen={() => openJob(j.id)} meta={`${j.id} · ${j.stage === "complete" ? "Completed" : j.nextAction} · ${personName(j.ownerId)}, ${fmtWhen(j.nextDue)} · ${plural(stageAge(j), "day")} in stage · ${money(j.estimate)}${a ? " · visit " + fmtDay(a.date) : ""}`} />;
          })}
        </div>
        {filtered.some((j) => j.blocked) && <div className="op-btns" style={{ marginTop: 10 }}><Btn size="sm" onClick={() => goModule("supply")}>Check supplier orders</Btn><Btn size="sm" variant="ghost" onClick={() => actions.addTask({ title: "Review blocked jobs", ownerId: "ali", due: TODAY + "T17:00" })}>Add review task</Btn></div>}
      </div>
    </div>
  );
}
